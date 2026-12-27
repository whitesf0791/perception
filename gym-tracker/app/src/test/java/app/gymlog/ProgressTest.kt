package app.gymlog

import app.gymlog.data.LoggedSet
import app.gymlog.data.Measure
import app.gymlog.data.Metric
import app.gymlog.data.MuscleGroup
import app.gymlog.data.SetEntry
import app.gymlog.data.WeightUnit
import app.gymlog.data.Workout
import app.gymlog.data.WorkoutExercise
import app.gymlog.data.WorkoutFull
import app.gymlog.data.WorkoutItem
import app.gymlog.data.axisTicks
import app.gymlog.data.estimatedMax
import app.gymlog.data.loggedExercises
import app.gymlog.data.metricsFor
import app.gymlog.data.personalBests
import app.gymlog.data.record
import app.gymlog.data.series
import app.gymlog.data.weeklySets
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class ProgressTest {
    private val zone = ZoneId.of("America/New_York")
    private fun at(time: String) = LocalDateTime.parse(time).atZone(zone).toInstant().toEpochMilli()
    private var ids = 0L

    private fun item(id: String, muscle: String, measure: Measure, vararg sets: Pair<Int, Double>) = WorkoutItem(
        WorkoutExercise(++ids, 0, id, id, muscle, measure, ids.toInt()), sets.map { SetEntry(++ids, 0, it.first, it.second, true) },
    )
    private fun workout(id: Long, time: String, vararg items: WorkoutItem) =
        WorkoutFull(Workout(id, "W", at(time), at(time) + 1), items.toList())
    private fun set(reps: Int, kg: Double, measure: Measure = Measure.REPS, workout: Long = 1) = LoggedSet(workout, workout, measure, reps, kg)

    @Test fun `personal bests need something to beat and are judged in date order`() {
        val lb = WeightUnit.LB.toKg(135.0)
        val history = listOf(
            // Newest first, as the database returns them.
            workout(5, "2026-03-05T10:00", item("bench", "chest", Measure.REPS, 3 to 70.0), item("plank", "abdominals", Measure.SECONDS, 45 to 0.0)),
            workout(4, "2026-03-04T10:00", item("bench", "chest", Measure.REPS, 9 to lb)),
            workout(3, "2026-03-03T10:00", item("bench", "chest", Measure.REPS, 8 to lb)),
            workout(2, "2026-03-02T10:00", item("bench", "chest", Measure.REPS, 8 to lb), item("plank", "abdominals", Measure.SECONDS, 40 to 0.0)),
        )
        val bests = personalBests(history)
        assertEquals(setOf(4L, 5L), bests.keys)
        assertEquals(mapOf("bench" to listOf(Metric.MAX)), bests[4])
        // Heavier for fewer reps: a weight record, but not a better estimated max.
        assertEquals(mapOf("bench" to listOf(Metric.WEIGHT), "plank" to listOf(Metric.COUNT)), bests[5])
        assertEquals(listOf("bench" to 4, "plank" to 2), loggedExercises(history).map { it.id to it.workouts })
    }

    @Test fun `series has the best set of each workout, oldest first`() {
        val sets = listOf(set(5, 80.0, workout = 2), set(8, 75.0, workout = 2), set(10, 60.0, workout = 1), set(9, 60.0, workout = 1))
        assertEquals(listOf(10 to 60.0, 5 to 80.0), series(sets, Metric.WEIGHT).map { it.set.reps to it.set.weightKg })
        assertEquals(listOf(80.0, 95.0), series(sets, Metric.MAX).map { it.value })
        // Same weight for more reps ranks higher; an exact repeat keeps the first date.
        val ties = listOf(set(8, 60.0, workout = 1), set(10, 60.0, workout = 2), set(10, 60.0, workout = 3))
        assertEquals(2L, record(ties, Metric.WEIGHT).set.workoutId)
        assertEquals(100.0, estimatedMax(set(1, 100.0))!!, 0.0)
        assertNull(estimatedMax(set(20, 50.0)))
        assertEquals(listOf(Metric.WEIGHT), metricsFor(listOf(set(20, 50.0))))
        assertEquals(listOf(Metric.COUNT), metricsFor(listOf(set(20, 0.0))))
        assertEquals(listOf(Metric.COUNT), metricsFor(listOf(set(60, 10.0, Measure.SECONDS))))
    }

    @Test fun `weeks follow the calendar, including the clock change`() {
        val history = listOf(
            // Saturday night and Sunday morning, either side of a Sunday week start and the US clock change.
            workout(1, "2026-03-07T23:30", item("bench", "chest", Measure.REPS, 5 to 70.0, 5 to 70.0)),
            workout(2, "2026-03-08T04:00", item("row", "lats", Measure.REPS, 5 to 70.0), item("pull", "traps", Measure.REPS, 5 to 0.0),
                item("run", "quadriceps", Measure.MINUTES, 30 to 0.0)),
            workout(3, "2025-11-01T10:00", item("bench", "chest", Measure.REPS, 5 to 70.0)),
        )
        fun weeks(first: DayOfWeek) = weeklySets(history, LocalDate.of(2026, 3, 10), first, zone)
        val sunday = weeks(DayOfWeek.SUNDAY)
        assertEquals(8, sunday.size)
        assertEquals(LocalDate.of(2026, 3, 8), sunday.last().start)
        assertEquals(mapOf(MuscleGroup.BACK to 2), sunday.last().sets)
        assertEquals(mapOf(MuscleGroup.CHEST to 2), sunday[6].sets)
        assertEquals(4, sunday.sumOf { it.total })
        assertEquals(listOf(4, 0), weeks(DayOfWeek.MONDAY).takeLast(2).map { it.total })
    }

    @Test fun `axis ticks are round, few, and enclose the data`() {
        for ((low, high) in listOf(60.0 to 80.0, 132.5 to 132.5, 1.0 to 1.0, 8.0 to 9.0, 0.5 to 700.0, 45.0 to 47.5, 1000.0 to 3000.0)) {
            val ticks = axisTicks(low, high)
            assertTrue("$low..$high $ticks", ticks.first() <= low && ticks.last() >= high && ticks.size in 3..6 && ticks.first() >= 0)
            assertTrue("$ticks", ticks.all { it == Math.rint(it) } && ticks.distinct().size == ticks.size)
        }
    }
}
