package app.gymlog.data

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt

/*
 * Builds one complete workout from body measurements, experience, goal, equipment and time.
 *
 * Suggested weights are starting estimates. Each exercise has a rough one-rep max for a new
 * male lifter as a fraction of bodyweight; that is scaled by sex, experience and age, converted to the
 * target reps, then cut by 10% to leave a margin. Once an exercise has been logged, the log
 * replaces the estimate.
 */

enum class Experience(val label: String, val strength: Double) {
    NEW("New", 1.0), SOME("Some", 1.4), EXPERIENCED("Experienced", 1.8)
}

enum class Goal(val label: String, val compoundReps: Int, val isolationReps: Int) {
    MUSCLE("Build muscle", 10, 12), STRENGTH("Get stronger", 6, 10), ENDURANCE("Endurance", 15, 15)
}

enum class Gear(val label: String) {
    BARBELL("Barbell"), DUMBBELLS("Dumbbells"), BENCH("Bench"),
    MACHINES("Machines & cables"), BARS("Pull-up & dip bars"),
}

/** How the load is counted, with the smallest weight and step available in each unit. */
enum class LoadKind(val note: String, val minKg: Double, val stepKg: Double, val minLb: Double, val stepLb: Double) {
    BAR("including the bar", 20.0, 2.5, 45.0, 5.0),
    PAIR("per dumbbell", 2.0, 2.0, 5.0, 5.0),
    SINGLE("one dumbbell", 2.0, 2.0, 5.0, 5.0),
    STACK("on the machine", 5.0, 5.0, 10.0, 10.0),
    BODY("bodyweight", 0.0, 0.0, 0.0, 0.0),
}

/** Kinds of movement, in the order they belong in a workout: big lifts first, core last. */
enum class Slot(val compound: Boolean) {
    SQUAT(true), HINGE(true), PRESS(true), VERTICAL_PULL(true), ROW(true), OVERHEAD(true),
    INCLINE(true), LEG_2(true), BACK_3(true), DIP(true),
    LEG_CURL(false), LEG_EXTENSION(false), LATERAL(false), CURL(false), TRICEPS(false),
    CURL_2(false), TRICEPS_2(false), CALF(false), GLUTE(false),
    LEG_RAISE(false), CRUNCH(false), PLANK(false),
}

/**
 * @param ratio a new lifter's estimated one-rep max as a fraction of bodyweight
 * @param simple easy to learn, so preferred for new lifters
 * @param min least experience it is offered to
 * @param body reps (or seconds) per experience level when done with bodyweight
 */
private class Option(
    val id: String, val kind: LoadKind, val ratio: Double, val gear: Set<Gear>,
    val simple: Boolean = true, val min: Experience = Experience.NEW, val body: List<Int> = emptyList(),
)

private fun barbell(id: String, ratio: Double, vararg extra: Gear, min: Experience = Experience.NEW) =
    Option(id, LoadKind.BAR, ratio, setOf(Gear.BARBELL, *extra), simple = false, min = min)
private fun pair(id: String, ratio: Double, vararg extra: Gear) =
    Option(id, LoadKind.PAIR, ratio, setOf(Gear.DUMBBELLS, *extra))
private fun single(id: String, ratio: Double, vararg extra: Gear) =
    Option(id, LoadKind.SINGLE, ratio, setOf(Gear.DUMBBELLS, *extra))
private fun machine(id: String, ratio: Double) = Option(id, LoadKind.STACK, ratio, setOf(Gear.MACHINES))
private fun body(id: String, vararg reps: Int) =
    Option(id, LoadKind.BODY, 0.0, emptySet(), body = reps.toList())
private fun hanging(id: String, vararg reps: Int) = Option(
    id, LoadKind.BODY, 0.0, setOf(Gear.BARS), simple = false, min = Experience.SOME, body = reps.toList(),
)

/** Best first. New lifters get the simple ones first; bodyweight versions are the fallback. */
private val options: Map<Slot, List<Option>> = mapOf(
    Slot.SQUAT to listOf(
        barbell("Barbell_Squat", 0.75), single("Goblet_Squat", 0.35), body("Bodyweight_Squat", 12, 18, 25),
    ),
    Slot.HINGE to listOf(
        barbell("Romanian_Deadlift", 0.75), barbell("Barbell_Deadlift", 1.0, min = Experience.SOME),
        pair("Stiff-Legged_Dumbbell_Deadlift", 0.3), body("Butt_Lift_Bridge", 12, 18, 25),
    ),
    Slot.LEG_2 to listOf(
        machine("Leg_Press", 1.3), pair("Dumbbell_Lunges", 0.18), body("Bodyweight_Walking_Lunge", 10, 16, 24),
    ),
    Slot.LEG_CURL to listOf(machine("Lying_Leg_Curls", 0.4)),
    Slot.LEG_EXTENSION to listOf(machine("Leg_Extensions", 0.5)),
    Slot.CALF to listOf(pair("Standing_Dumbbell_Calf_Raise", 0.25)),
    Slot.GLUTE to listOf(barbell("Barbell_Hip_Thrust", 0.9, Gear.BENCH), body("Butt_Lift_Bridge", 12, 18, 25)),
    Slot.PRESS to listOf(
        barbell("Barbell_Bench_Press_-_Medium_Grip", 0.5, Gear.BENCH),
        pair("Dumbbell_Bench_Press", 0.2, Gear.BENCH),
        pair("Dumbbell_Bench_Press_with_Neutral_Grip", 0.2, Gear.BENCH),
        body("Pushups", 8, 14, 20),
    ),
    Slot.INCLINE to listOf(
        barbell("Barbell_Incline_Bench_Press_-_Medium_Grip", 0.42, Gear.BENCH),
        pair("Incline_Dumbbell_Press", 0.17, Gear.BENCH), body("Push-Up_Wide", 6, 12, 18),
    ),
    Slot.DIP to listOf(hanging("Dips_-_Chest_Version", 6, 6, 10)),
    Slot.VERTICAL_PULL to listOf(
        hanging("Pullups", 4, 4, 8), machine("Wide-Grip_Lat_Pulldown", 0.6),
        machine("Underhand_Cable_Pulldowns", 0.6), hanging("Chin-Up", 5, 5, 9),
    ),
    Slot.ROW to listOf(
        barbell("Bent_Over_Barbell_Row", 0.5), machine("Seated_Cable_Rows", 0.55),
        single("One-Arm_Dumbbell_Row", 0.25, Gear.BENCH), pair("Bent_Over_Two-Dumbbell_Row", 0.18),
        body("Superman", 10, 14, 18),
    ),
    Slot.BACK_3 to listOf(
        single("One-Arm_Dumbbell_Row", 0.25, Gear.BENCH), machine("Seated_Cable_Rows", 0.55),
        machine("Close-Grip_Front_Lat_Pulldown", 0.6), body("Superman", 10, 14, 18),
    ),
    Slot.OVERHEAD to listOf(barbell("Standing_Military_Press", 0.35), pair("Standing_Dumbbell_Press", 0.14)),
    Slot.LATERAL to listOf(pair("Side_Lateral_Raise", 0.07)),
    Slot.CURL to listOf(barbell("Barbell_Curl", 0.28), pair("Dumbbell_Bicep_Curl", 0.11)),
    Slot.CURL_2 to listOf(pair("Hammer_Curls", 0.12)),
    Slot.TRICEPS to listOf(
        machine("Triceps_Pushdown", 0.3), machine("Triceps_Pushdown_-_Rope_Attachment", 0.26),
        single("Standing_Dumbbell_Triceps_Extension", 0.18), body("Push-Ups_-_Close_Triceps_Position", 6, 10, 16),
    ),
    Slot.TRICEPS_2 to listOf(
        single("Standing_Dumbbell_Triceps_Extension", 0.18), hanging("Dips_-_Triceps_Version", 6, 6, 10),
    ),
    Slot.PLANK to listOf(body("Plank", 25, 40, 60)),
    Slot.CRUNCH to listOf(body("Crunches", 12, 16, 22)),
    Slot.LEG_RAISE to listOf(hanging("Hanging_Leg_Raise", 6, 8, 12)),
)

/** Slots for each target, most important first. */
private val slotsFor = mapOf(
    MuscleGroup.CHEST to listOf(Slot.PRESS, Slot.INCLINE, Slot.DIP),
    MuscleGroup.BACK to listOf(Slot.VERTICAL_PULL, Slot.ROW, Slot.BACK_3),
    MuscleGroup.SHOULDERS to listOf(Slot.OVERHEAD, Slot.LATERAL),
    MuscleGroup.ARMS to listOf(Slot.CURL, Slot.TRICEPS, Slot.CURL_2, Slot.TRICEPS_2),
    MuscleGroup.CORE to listOf(Slot.PLANK, Slot.CRUNCH, Slot.LEG_RAISE),
    MuscleGroup.LEGS to listOf(Slot.SQUAT, Slot.HINGE, Slot.LEG_2, Slot.LEG_CURL, Slot.LEG_EXTENSION, Slot.CALF, Slot.GLUTE),
)

val trainableGroups = slotsFor.keys.toList()
val generatorExerciseIds = options.values.flatten().map { it.id }.toSet()

data class PlanRequest(
    val heightCm: Double,
    val weightKg: Double,
    val age: Int?,
    val experience: Experience,
    val goal: Goal,
    val groups: Set<MuscleGroup>,
    val gear: Set<Gear>,
    val minutes: Int,
    val unit: WeightUnit,
    val sex: Sex,
)

data class PlanItem(
    val exerciseId: String, val slot: Slot, val group: MuscleGroup, val kind: LoadKind,
    val sets: Int, val reps: Int, val weightKg: Double, val fromHistory: Boolean,
)

/**
 * [missing] lists targets that nothing in the chosen equipment can train.
 * [used] means it was started or saved as it is, so there is nothing left to lose.
 */
data class Plan(
    val request: PlanRequest, val items: List<PlanItem>, val missing: List<MuscleGroup>, val version: Int,
    val used: Boolean = false,
) {
    val name
        get() = request.groups.sortedBy { it.ordinal }.let { groups ->
            if (groups.size == trainableGroups.size) "Full Body" else groups.joinToString(", ") { it.label }
        }
    val minutes get() = ((WARM_UP_SECONDS + items.sumOf { seconds(it) }) / 60.0).roundToInt()
}

private const val WARM_UP_SECONDS = 300
private const val MAX_EXERCISES = 8

private fun measureOf(id: String) = if (id == "Plank") Measure.SECONDS else Measure.REPS

/** Heavier sets need longer rests. */
fun restSeconds(reps: Int, measure: Measure) = when {
    measure != Measure.REPS -> 60
    reps <= 6 -> 150
    reps <= 12 -> 90
    else -> 60
}

private fun seconds(item: PlanItem): Int {
    val measure = measureOf(item.exerciseId)
    val work = if (measure == Measure.SECONDS) item.reps else item.reps * 4
    return 60 + item.sets * (work + restSeconds(item.reps, measure))
}

/**
 * Bodyweight used to estimate strength. Above a BMI of 25 only 40% of the extra weight counts,
 * because added body fat raises scale weight much faster than strength.
 */
fun strengthWeight(heightCm: Double, weightKg: Double): Double {
    val reference = 25 * (heightCm / 100) * (heightCm / 100)
    return if (weightKg <= reference) weightKg else reference + 0.4 * (weightKg - reference)
}

/**
 * Women average about 52% of men's upper-body and 66% of men's lower-body strength (Miller et al., 1993,
 * PubMed 8477683). Per kilogram of bodyweight the gap is smaller, since the average woman weighs less.
 */
private fun sexFactor(sex: Sex, group: MuscleGroup) = when {
    sex == Sex.MALE -> 1.0
    group == MuscleGroup.LEGS -> 0.75
    else -> 0.6
}

/** Bodyweight exercises limited by upper-body strength. */
private val upperBodySlots =
    setOf(Slot.PRESS, Slot.INCLINE, Slot.DIP, Slot.VERTICAL_PULL, Slot.TRICEPS, Slot.TRICEPS_2)

private fun ageFactor(age: Int?) = when {
    age == null -> 1.0
    age < 18 || age >= 65 -> 0.8
    age >= 50 -> 0.9
    else -> 1.0
}

/** Rounds to a weight that exists in the gym. */
private fun LoadKind.round(kg: Double, unit: WeightUnit): Double {
    val (min, step) = if (unit == WeightUnit.KG) minKg to stepKg else minLb to stepLb
    val value = kg / unit.toKg(1.0)
    // Dumbbells round to nearest because steps are large next to the weight; the rest round down.
    val steps = (value - min) / step
    val whole = if (this == LoadKind.PAIR || this == LoadKind.SINGLE) steps.roundToInt().toDouble() else floor(steps + 1e-6)
    return unit.toKg(min + max(whole, 0.0) * step)
}

private fun oneRepMax(weightKg: Double, reps: Int) = weightKg * (1 + reps / 30.0)
private fun weightFor(oneRepMax: Double, reps: Int) = oneRepMax / (1 + reps / 30.0) * 0.9

/** Next weight from the last session: one step up if every top set reached the target reps. */
private fun nextWeight(kind: LoadKind, last: List<LoggedSet>, reps: Int, unit: WeightUnit): Double {
    val top = last.maxOf { it.weightKg }
    val topSets = last.filter { it.weightKg == top }
    val step = unit.toKg(if (unit == WeightUnit.KG) kind.stepKg else kind.stepLb)
    val scaled = kind.round(weightFor(oneRepMax(top, topSets.maxOf { it.reps }), reps), unit)
    return when {
        topSets.all { it.reps >= reps } -> max(top + step, scaled)
        topSets.any { it.reps >= reps - 2 } -> top
        else -> minOf(top, scaled)
    }
}

private fun PlanRequest.item(option: Option, slot: Slot, group: MuscleGroup, sets: Int, last: List<LoggedSet>): PlanItem? {
    if (!gear.containsAll(option.gear) || experience < option.min) return null
    val upperBody = option.kind == LoadKind.BODY && slot in upperBodySlots
    // Pull-ups and dips lift the whole body, so they wait for more strength where the average is lower.
    if (sex == Sex.FEMALE && upperBody && Gear.BARS in option.gear && experience < Experience.EXPERIENCED) return null
    fun item(reps: Int, weightKg: Double, fromHistory: Boolean) =
        PlanItem(option.id, slot, group, option.kind, sets, reps, weightKg, fromHistory)

    if (option.kind == LoadKind.BODY) {
        val added = last.maxOfOrNull { it.weightKg } ?: 0.0
        val reps = option.body[experience.ordinal] * if (upperBody) sexFactor(sex, group) else 1.0
        return item(reps.roundToInt(), added, added > 0)
    }
    val reps = if (slot.compound) goal.compoundReps else goal.isolationReps
    if (last.any { it.weightKg > 0 }) return item(reps, nextWeight(option.kind, last, reps, unit), true)
    val max = strengthWeight(heightCm, weightKg) * option.ratio * sexFactor(sex, group) * experience.strength * ageFactor(age)
    val target = weightFor(max, reps)
    val bar = if (unit == WeightUnit.KG) LoadKind.BAR.minKg else unit.toKg(LoadKind.BAR.minLb)
    // Someone who would struggle with an empty bar gets the dumbbell or machine version instead.
    if (option.kind == LoadKind.BAR && target < bar * 0.95) return null
    return item(reps, option.kind.round(target, unit), false)
}

/** Everything that could fill a slot, best first. */
private fun PlanRequest.choices(slot: Slot, group: MuscleGroup, sets: Int, history: Map<String, List<LoggedSet>>) =
    options.getValue(slot)
        .sortedBy { if (it.body.isNotEmpty() && it.gear.isEmpty()) 2 else if (experience == Experience.NEW && !it.simple) 1 else 0 }
        .mapNotNull { item(it, slot, group, sets, history[it.id].orEmpty()) }

/**
 * @param history the most recent session of each exercise that has been logged
 * @param version 0 gives the first choice for each movement; higher numbers rotate through the others
 */
fun generatePlan(request: PlanRequest, history: Map<String, List<LoggedSet>>, version: Int = 0): Plan {
    val sets = if (request.minutes <= 30) 2 else 3
    val budget = request.minutes * 60 - WARM_UP_SECONDS
    val chosen = mutableListOf<PlanItem>()
    val groups = request.groups.filter { it in slotsFor }.sortedBy { it.ordinal }

    fun pick(slot: Slot, group: MuscleGroup): PlanItem? {
        val free = request.choices(slot, group, sets, history).filter { c -> chosen.none { it.exerciseId == c.exerciseId } }
        // Bodyweight stand-ins only join the rotation when there is nothing to load.
        val loaded = free.filter { it.kind != LoadKind.BODY || slot == Slot.VERTICAL_PULL }.ifEmpty { free }
        return loaded.getOrNull(if (loaded.isEmpty()) 0 else version % loaded.size)
    }

    // Every target gets one exercise, then targets take turns until the time is used up.
    val queues = groups.associateWith { slotsFor.getValue(it).toMutableList() }
    var first = true
    while (queues.values.any { it.isNotEmpty() } && chosen.size < MAX_EXERCISES) {
        for ((group, slots) in queues) {
            var item: PlanItem? = null
            while (item == null && slots.isNotEmpty()) item = pick(slots.removeAt(0), group)
            if (item == null || chosen.size >= MAX_EXERCISES) continue
            if (first || chosen.sumOf(::seconds) + seconds(item) <= budget) chosen += item
        }
        first = false
    }
    val ordered = chosen.sortedBy { it.slot }.toMutableList()
    // Covering every target can overrun, so trim sets from the end, where the smaller exercises are.
    for (i in ordered.indices.reversed()) {
        if (ordered.sumOf(::seconds) > budget) ordered[i] = ordered[i].copy(sets = 2)
    }
    // Time left over goes into a fourth set, starting with the biggest lifts.
    for (i in ordered.indices) {
        if (ordered[i].sets < 3) continue
        val more = ordered[i].copy(sets = 4)
        if (ordered.sumOf(::seconds) - seconds(ordered[i]) + seconds(more) <= budget) ordered[i] = more
    }
    return Plan(request, ordered, groups.filter { g -> ordered.none { it.group == g } }, version)
}

/** Replaces one exercise with the next alternative for the same target, or null when there is none. */
fun swapItem(plan: Plan, index: Int, history: Map<String, List<LoggedSet>>): PlanItem? {
    val old = plan.items[index]
    val used = plan.items.map { it.exerciseId }.toSet() - old.exerciseId
    val slots = listOf(old.slot) + (slotsFor.getValue(old.group) - old.slot)
    val all = slots.flatMap { plan.request.choices(it, old.group, old.sets, history) }
        .distinctBy { it.exerciseId }.filter { it.exerciseId !in used }.sortedBy { it.exerciseId }
    if (all.size < 2) return null
    return all[(all.indexOfFirst { it.exerciseId == old.exerciseId } + 1) % all.size]
}
