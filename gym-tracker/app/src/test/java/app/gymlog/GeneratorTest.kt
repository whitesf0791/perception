package app.gymlog

import app.gymlog.data.Experience
import app.gymlog.data.Gear
import app.gymlog.data.Goal
import app.gymlog.data.LoadKind
import app.gymlog.data.LoggedSet
import app.gymlog.data.Measure
import app.gymlog.data.MuscleGroup
import app.gymlog.data.PlanRequest
import app.gymlog.data.Sex
import app.gymlog.data.WeightUnit
import app.gymlog.data.generatePlan
import app.gymlog.data.generatorExerciseIds
import app.gymlog.data.illustrations
import app.gymlog.data.strengthWeight
import app.gymlog.data.swapItem
import app.gymlog.data.trainableGroups
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GeneratorTest {
    private val base = PlanRequest(
        180.0, 80.0, 35, Experience.NEW, Goal.MUSCLE, trainableGroups.toSet(), Gear.entries.toSet(), 45, WeightUnit.KG, Sex.MALE,
    )
    private val bench = "Barbell_Bench_Press_-_Medium_Grip"

    private fun <T> subsets(items: List<T>) = (0 until (1 shl items.size)).map { bits ->
        items.filterIndexed { i, _ -> bits shr i and 1 == 1 }.toSet()
    }

    @Test fun `every combination gives a usable workout`() {
        val bad = mutableListOf<String>()
        for (experience in Experience.entries) for (goal in Goal.entries) for (gear in subsets(Gear.entries))
            for (groups in subsets(trainableGroups).filter { it.isNotEmpty() }) for (minutes in listOf(30, 60)) for (version in 0..1) for (sex in Sex.entries) {
                val r = base.copy(experience = experience, goal = goal, gear = gear, groups = groups, minutes = minutes, sex = sex, weightKg = if (sex == Sex.MALE) 80.0 else 62.0)
                val plan = generatePlan(r, emptyMap(), version)
                val ids = plan.items.map { it.exerciseId }
                val problem = when {
                    ids.toSet().size != ids.size -> "duplicate"
                    plan.items.size > 8 -> "too many"
                    plan.items.any { it.sets !in 2..4 || it.reps < 1 } -> "sets or reps"
                    plan.items.any { (it.kind == LoadKind.BODY) != (it.weightKg == 0.0) } -> "weight"
                    plan.items.map { it.slot } != plan.items.map { it.slot }.sorted() -> "order"
                    plan.items.map { it.group }.toSet() + plan.missing != groups -> "target dropped silently"
                    // One exercise per target is guaranteed, so only longer plans must fit the time.
                    plan.items.size > groups.size && plan.minutes > minutes -> "over time ${plan.minutes}"
                    plan.items.any { it.kind == LoadKind.BAR } && Gear.BARBELL !in gear -> "gear"
                    plan.items.any { it.kind == LoadKind.STACK } && Gear.MACHINES !in gear -> "gear"
                    else -> null
                }
                if (problem != null) bad += "$problem: $experience $goal $gear $groups $minutes v$version $ids"
            }
        assertEquals("${bad.size} bad, first: ${bad.firstOrNull()}", 0, bad.size)
    }

    @Test fun `everything the generator can pick has a diagram`() =
        assertEquals(emptySet<String>(), generatorExerciseIds - illustrations.keys)

    @Test fun `full gear covers every target and no gear reports what it cannot train`() {
        assertEquals(emptyList<MuscleGroup>(), generatePlan(base, emptyMap()).missing)
        assertEquals(listOf(MuscleGroup.SHOULDERS), generatePlan(base.copy(gear = emptySet()), emptyMap()).missing)
    }

    @Test fun `new lifters are never given exercises that need a base of strength`() {
        val hard = setOf("Pullups", "Chin-Up", "Barbell_Deadlift", "Dips_-_Chest_Version", "Dips_-_Triceps_Version", "Hanging_Leg_Raise")
        val offered = (0..6).flatMap { v -> trainableGroups.flatMap { g -> generatePlan(base.copy(groups = setOf(g), minutes = 60), emptyMap(), v).items } }
        assertEquals(emptySet<String>(), offered.map { it.exerciseId }.toSet() intersect hard)
    }

    @Test fun `suggested weights are cautious, real, and scale with the person`() {
        fun benchKg(r: PlanRequest) = generatePlan(
            r.copy(groups = setOf(MuscleGroup.CHEST), gear = setOf(Gear.BARBELL, Gear.BENCH)), emptyMap(),
        ).items.find { it.exerciseId == bench }?.weightKg
        assertEquals(25.0, benchKg(base)!!, 0.01)
        assertTrue(benchKg(base.copy(experience = Experience.EXPERIENCED))!! > benchKg(base)!!)
        assertTrue(benchKg(base.copy(goal = Goal.STRENGTH))!! > benchKg(base)!!)
        assertTrue(benchKg(base.copy(age = 70))?.let { it < 25.0 } ?: true)
        // An empty bar would be too heavy, so the barbell isn't offered at all.
        assertEquals(null, benchKg(base.copy(weightKg = 50.0)))
        val pounds = benchKg(base.copy(unit = WeightUnit.LB))!! / WeightUnit.LB.toKg(1.0)
        assertEquals(0.0, pounds % 5, 0.001)
    }

    @Test fun `women start lighter, most of all in the upper body, and keep what they have logged`() {
        val gear = setOf(Gear.MACHINES)
        fun plan(sex: Sex, group: MuscleGroup, history: Map<String, List<LoggedSet>> = emptyMap()) =
            generatePlan(base.copy(sex = sex, groups = setOf(group), gear = gear, weightKg = 100.0, heightCm = 200.0), history).items
        fun kg(sex: Sex, group: MuscleGroup) = plan(sex, group).first { it.weightKg > 0 }.weightKg
        // Machines go up in 5 kg steps and round down, so each result can be up to one step off the exact factor.
        assertEquals(kg(Sex.MALE, MuscleGroup.LEGS) * 0.75, kg(Sex.FEMALE, MuscleGroup.LEGS), 5.0)
        assertEquals(kg(Sex.MALE, MuscleGroup.BACK) * 0.6, kg(Sex.FEMALE, MuscleGroup.BACK), 5.0)

        val id = plan(Sex.FEMALE, MuscleGroup.BACK)[0].exerciseId
        val log = mapOf(id to listOf(LoggedSet(1, 0, Measure.REPS, 10, 50.0)))
        assertEquals(plan(Sex.MALE, MuscleGroup.BACK, log)[0].weightKg, plan(Sex.FEMALE, MuscleGroup.BACK, log)[0].weightKg, 0.0)

        fun bars(e: Experience) = generatePlan(
            base.copy(sex = Sex.FEMALE, experience = e, gear = setOf(Gear.BARS), groups = setOf(MuscleGroup.BACK)), emptyMap(),
        ).items.any { it.exerciseId == "Pullups" }
        assertFalse(bars(Experience.SOME))
        assertTrue(bars(Experience.EXPERIENCED))
    }

    @Test fun `extra body mass above the reference counts less`() {
        assertEquals(80.0, strengthWeight(180.0, 80.0), 0.0)
        assertEquals(81.0 + 0.4 * 39, strengthWeight(180.0, 120.0), 0.001)
        assertTrue(strengthWeight(165.0, 120.0) < strengthWeight(190.0, 120.0))
    }

    @Test fun `logged results replace the estimate and move up only when earned`() {
        val request = base.copy(experience = Experience.SOME, groups = setOf(MuscleGroup.CHEST))
        fun next(vararg sets: Pair<Int, Double>) = generatePlan(
            request, mapOf(bench to sets.map { LoggedSet(1, 0, Measure.REPS, it.first, it.second) }),
        ).items.first { it.exerciseId == bench }
        assertEquals(62.5, next(10 to 60.0, 10 to 60.0).weightKg, 0.0)
        assertTrue(next(10 to 60.0).fromHistory)
        assertEquals(60.0, next(10 to 60.0, 8 to 60.0).weightKg, 0.0)
        assertTrue(next(4 to 60.0).weightKg < 60.0)
    }

    @Test fun `swap changes one exercise without repeating another, and shuffle changes the plan`() {
        val plan = generatePlan(base, emptyMap())
        plan.items.indices.forEach { i ->
            val next = swapItem(plan, i, emptyMap()) ?: return@forEach
            assertNotEquals(plan.items[i].exerciseId, next.exerciseId)
            assertFalse(next.exerciseId in plan.items.map { it.exerciseId })
            assertEquals(plan.items[i].group, next.group)
        }
        assertNotEquals(plan.items.map { it.exerciseId }, generatePlan(base, emptyMap(), 1).items.map { it.exerciseId })
    }

    @Test fun `print samples`() {
        val samples = listOf(
            base, base.copy(unit = WeightUnit.LB, weightKg = 95.0, experience = Experience.SOME),
            base.copy(gear = emptySet()), base.copy(experience = Experience.EXPERIENCED, goal = Goal.STRENGTH, minutes = 60),
            base.copy(sex = Sex.FEMALE, heightCm = 165.0, weightKg = 65.0),
            base.copy(sex = Sex.FEMALE, heightCm = 165.0, weightKg = 65.0, unit = WeightUnit.LB, experience = Experience.SOME, minutes = 60),
            base.copy(groups = setOf(MuscleGroup.ARMS), minutes = 60), base.copy(minutes = 30),
        )
        samples.forEach { r ->
            val p = generatePlan(r, emptyMap())
            println("== ${p.name} ${r.experience} ${r.goal} ${r.minutes} -> ${p.minutes} min; missing ${p.missing}")
            p.items.forEach { println("   ${it.exerciseId} ${it.sets}x${it.reps} @ ${r.unit.format(it.weightKg)} ${r.unit.label} (${it.kind.note})") }
        }
    }
}
