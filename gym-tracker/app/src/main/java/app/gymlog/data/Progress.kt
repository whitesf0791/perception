package app.gymlog.data

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.pow

enum class Metric { WEIGHT, MAX, COUNT }

/** The Epley estimate gets unreliable in long sets, so those don't count toward it. */
private const val MAX_REPS_FOR_ESTIMATE = 12

/** One rep already is the maximum; the formula would add to it. */
fun estimatedMax(set: LoggedSet): Double? = when {
    set.measure != Measure.REPS || set.weightKg <= 0 || set.reps !in 1..MAX_REPS_FOR_ESTIMATE -> null
    set.reps == 1 -> set.weightKg
    else -> set.weightKg * (1 + set.reps / 30.0)
}

private fun valueOf(set: LoggedSet, metric: Metric): Double? = when (metric) {
    Metric.WEIGHT -> set.weightKg.takeIf { it > 0 }
    Metric.MAX -> estimatedMax(set)
    Metric.COUNT -> set.reps.toDouble()
}

/** The best set of one workout. */
data class Point(val value: Double, val set: LoggedSet)

/** Heaviest first, then most reps. The margin absorbs rounding from converting pounds to kilograms. */
private val ranking = Comparator<Point> { a, b ->
    if (kotlin.math.abs(a.value - b.value) > 1e-6) a.value.compareTo(b.value) else a.set.reps.compareTo(b.set.reps)
}

private fun best(sets: List<LoggedSet>, metric: Metric): Point? =
    sets.mapNotNull { s -> valueOf(s, metric)?.let { Point(it, s) } }.maxWithOrNull(ranking)

/** What can be charted: weights when any were logged, otherwise reps or time. */
fun metricsFor(sets: List<LoggedSet>) = when {
    sets.none { it.measure == Measure.REPS && it.weightKg > 0 } -> listOf(Metric.COUNT)
    sets.none { estimatedMax(it) != null } -> listOf(Metric.WEIGHT)
    else -> listOf(Metric.WEIGHT, Metric.MAX)
}

/** One point per workout, oldest first. */
fun series(sets: List<LoggedSet>, metric: Metric): List<Point> =
    sets.groupBy { it.workoutId }.values.mapNotNull { best(it, metric) }.sortedBy { it.set.startedAt }

/** The best of all workouts; of equal ones the earliest, the day it was set. */
fun record(sets: List<LoggedSet>, metric: Metric): Point = series(sets, metric).maxWith(ranking)

private fun WorkoutFull.setsByExercise() = items.groupBy({ it.exercise.exerciseId }) { item ->
    item.sets.filter { it.done }.map { LoggedSet(workout.id, workout.startedAt, item.exercise.measure, it.reps, it.weightKg) }
}.mapValues { it.value.flatten() }.filterValues { it.isNotEmpty() }

/**
 * Per workout and exercise, the metrics that beat every earlier workout.
 * The first time an exercise is logged there is nothing to beat, so it doesn't count.
 */
fun personalBests(history: List<WorkoutFull>): Map<Long, Map<String, List<Metric>>> {
    val records = mutableMapOf<Pair<String, Metric>, Double>()
    return history.sortedWith(compareBy({ it.workout.startedAt }, { it.workout.id })).associate { w ->
        w.workout.id to w.setsByExercise().mapValues { (id, sets) ->
            metricsFor(sets).filter { metric ->
                val value = best(sets, metric)?.value ?: return@filter false
                val old = records[id to metric]
                // The margin absorbs rounding from converting pounds to kilograms.
                val beaten = old == null || value > old + 1e-6
                if (beaten) records[id to metric] = value
                beaten && old != null
            }
        }.filterValues { it.isNotEmpty() }
    }.filterValues { it.isNotEmpty() }
}

data class LoggedExercise(val id: String, val name: String, val muscle: String, val workouts: Int)

/** Every exercise in the history, most recently done first. */
fun loggedExercises(history: List<WorkoutFull>): List<LoggedExercise> =
    history.sortedByDescending { it.workout.startedAt }
        .flatMap { w -> w.items.filter { i -> i.sets.any { it.done } }.map { w.workout.id to it.exercise } }
        .groupBy { it.second.exerciseId }
        .map { (id, rows) ->
            LoggedExercise(id, rows[0].second.name, rows[0].second.muscle, rows.distinctBy { it.first }.size)
        }

data class WeekSets(val start: LocalDate, val sets: Map<MuscleGroup, Int>) {
    val total get() = sets.values.sum()
}

/** Completed sets per main muscle for the last [weeks] weeks, oldest first. Exercises counted in minutes are cardio and left out. */
fun weeklySets(
    history: List<WorkoutFull>, today: LocalDate, firstDay: DayOfWeek, zone: ZoneId, weeks: Int = 8,
): List<WeekSets> {
    fun weekOf(day: LocalDate) = day.with(TemporalAdjusters.previousOrSame(firstDay))
    val byWeek = history.groupBy { weekOf(Instant.ofEpochMilli(it.workout.startedAt).atZone(zone).toLocalDate()) }
    return (weeks - 1 downTo 0).map { ago ->
        val start = weekOf(today).minusWeeks(ago.toLong())
        val items = byWeek[start].orEmpty().flatMap { it.items }.filter { it.exercise.measure != Measure.MINUTES }
        WeekSets(
            start,
            items.groupingBy { groupOf(it.exercise.muscle) }.fold(0) { n, item -> n + item.sets.count { it.done } }
                .filterValues { it > 0 },
        )
    }
}

/** Three to six round numbers that enclose every value. */
fun axisTicks(low: Double, high: Double): List<Double> {
    val span = (high - low).takeIf { it > 1e-6 } ?: maxOf(high * 0.1, 2.0)
    val raw = span / 3
    val power = 10.0.pow(floor(log10(raw)))
    val step = maxOf(1.0, listOf(1.0, 2.0, 5.0, 10.0).first { it * power >= raw - 1e-9 } * power)
    val first = floor((if (high - low > 1e-6) low else low - span / 2).coerceAtLeast(0.0) / step + 1e-9).toLong()
    val last = maxOf(ceil(high / step - 1e-9).toLong(), first + 2)
    return (first..last).map { it * step }
}
