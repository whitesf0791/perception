package app.gymlog

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import app.gymlog.data.GymDatabase
import app.gymlog.data.GymRepository
import app.gymlog.data.HealthRepository
import app.gymlog.data.Measure
import app.gymlog.data.MuscleGroup
import app.gymlog.data.Routine
import app.gymlog.data.Sex
import app.gymlog.data.WeightUnit
import app.gymlog.data.allMuscles
import app.gymlog.data.parseWeight
import app.gymlog.data.programs
import app.gymlog.ui.filterExercises
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.io.IOException
import java.nio.file.Files

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class DataTest {
    private lateinit var db: GymDatabase
    private lateinit var repo: GymRepository
    private val dao get() = repo.dao
    private val bench = "Barbell_Bench_Press_-_Medium_Grip"

    @Before fun open() = runBlocking {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, GymDatabase::class.java).build()
        repo = GymRepository(context, db)
        repo.seedExercises()
    }

    @After fun close() = db.close()

    private suspend fun active() = dao.activeWorkout().first()

    @Test fun `every bundled exercise loads once and belongs to a muscle group`() = runBlocking {
        repo.seedExercises()
        val all = dao.exercises().first()
        assertEquals(897, all.size)
        assertEquals(emptyList<String>(), all.map { it.muscle }.distinct() - allMuscles.toSet())
        assertEquals(897, filterExercises(all, "", null, null, false).values.sumOf { it.size })
    }

    @Test fun `filter combines muscle group, equipment and words in any order`() = runBlocking {
        val hits = filterExercises(dao.exercises().first(), "press dumbbell", MuscleGroup.CHEST, "dumbbell", false)
        assertEquals(setOf("chest"), hits.keys)
        assertTrue(hits.getValue("chest").any { it.name == "Dumbbell Bench Press" })
        assertTrue(hits.getValue("chest").all { it.equipment == "dumbbell" })
    }

    @Test fun `finishing keeps only completed sets and the next workout is prefilled from them`() = runBlocking {
        repo.startEmpty()
        val id = active()!!.workout.id
        repo.addToWorkout(id, bench)
        repo.addToWorkout(id, "Plank")
        val (first, second) = active()!!.items[0].sets
        dao.setWeight(first.id, 80.0); dao.setReps(first.id, 5); dao.setDone(first.id, true)
        dao.setWeight(second.id, 82.5); dao.setReps(second.id, 4); dao.setDone(second.id, true)
        repo.finish(id)

        assertNull(active())
        val log = dao.history().first().single()
        assertEquals(listOf(5 to 80.0, 4 to 82.5), log.items.single().sets.map { it.reps to it.weightKg })
        assertEquals(730.0, log.volumeKg, 0.001)

        repo.startEmpty()
        repo.addToWorkout(active()!!.workout.id, bench)
        val next = active()!!.items.single().sets
        assertEquals(listOf(5 to 80.0, 4 to 82.5), next.map { it.reps to it.weightKg })
        assertTrue(next.none { it.done })
    }

    @Test fun `a set without reps cannot be done`() = runBlocking {
        repo.startEmpty()
        repo.addToWorkout(active()!!.workout.id, bench)
        val set = active()!!.items[0].sets[0].id
        dao.setDone(set, true)
        assertEquals(1, active()!!.doneSets)
        dao.setReps(set, 0)
        assertEquals(0, active()!!.doneSets)
        dao.setDone(set, true)
        assertEquals(0, active()!!.doneSets)
    }

    @Test fun `routine starts with its targets, saves and repeats, and never replaces a running workout`() = runBlocking {
        val routineId = dao.insertRoutine(Routine(name = "Push"))
        repo.addToRoutine(routineId, bench)
        val item = dao.getRoutine(routineId)!!.items.single().item
        dao.setRoutineSets(item.id, 4); dao.setRoutineReps(item.id, 8); dao.setRoutineWeight(item.id, 60.0)
        repo.startRoutine(routineId)
        repo.startEmpty()
        val workout = active()!!
        assertEquals("Push", workout.workout.name)
        assertEquals(List(4) { 8 to 60.0 }, workout.items.single().sets.map { it.reps to it.weightKg })

        workout.items.single().sets.forEach { dao.setDone(it.id, true) }
        repo.finish(workout.workout.id)
        repo.saveAsRoutine(workout.workout.id)
        val copy = dao.routines().first().last().items.single().item
        assertEquals(Triple(4, 8, 60.0), Triple(copy.sets, copy.reps, copy.weightKg))
        repo.repeatWorkout(workout.workout.id)
        assertEquals(4, active()!!.items.single().sets.size)
        assertEquals(0, active()!!.doneSets)
    }

    @Test fun `programs start and save with the last weight used`() = runBlocking {
        val program = programs.first { it.id == "push" }
        repo.startEmpty()
        val first = active()!!.workout.id
        repo.addToWorkout(first, bench)
        val set = active()!!.items[0].sets[0]
        dao.setWeight(set.id, 70.0); dao.setDone(set.id, true)
        repo.finish(first)

        repo.startTargets(program.name, repo.targets(program))
        val items = active()!!.items
        assertEquals(program.items.map { it.exerciseId to it.sets }, items.map { it.exercise.exerciseId to it.sets.size })
        assertTrue(items[0].sets.all { it.reps == 8 && it.weightKg == 70.0 && !it.done })

        repo.saveTargets(program.name, repo.targets(program))
        val saved = dao.routines().first().single().items
        assertEquals(program.items.map { it.exerciseId to it.count }, saved.map { it.item.exerciseId to it.item.reps })
        assertEquals(70.0, saved[0].item.weightKg, 0.0)
    }

    @Test fun `deleting a custom exercise keeps its history`() = runBlocking {
        repo.addCustomExercise("Sled Drag", "quadriceps", "other", Measure.REPS)
        val custom = dao.exercises().first().single { it.custom }
        repo.startEmpty()
        val id = active()!!.workout.id
        repo.addToWorkout(id, custom.id)
        dao.setDone(active()!!.items[0].sets[0].id, true)
        repo.finish(id)
        dao.deleteCustomExercise(custom.id)
        assertEquals("Sled Drag", dao.history().first().single().items.single().exercise.name)
        repo.saveAsRoutine(id)
    }

    @Test fun `weights survive unit conversion`() {
        listOf("135", "45.5", "2.25", "0").forEach {
            assertEquals(it, WeightUnit.LB.format(WeightUnit.LB.toKg(parseWeight(it)!!)))
        }
        assertEquals(62.5, parseWeight("62,5")!!, 0.0)
        assertEquals(0.0, parseWeight("")!!, 0.0)
        listOf(".", "-5", "NaN", "1e9").forEach { assertNull(it, parseWeight(it)) }
    }

    @Test fun `health guidance is requested for the right sex, cached, and available offline`() = runBlocking {
        val json = javaClass.getResource("/myhealthfinder.json")!!.readText()
        val dir = Files.createTempDirectory("health").toFile()
        val urls = mutableListOf<String>()
        var online = true
        val health = HealthRepository(dir) { urls += it; if (online) json else throw IOException("offline") }

        val topics = health.topics(35, Sex.MALE, force = false)
        assertTrue(urls.single().endsWith("?age=35&sex=male"))
        assertEquals("Blood pressure screening", topics[0].title)
        assertFalse(topics.flatMap { it.sections }.any { it.title == "null" })
        assertEquals(topics, health.topics(35, Sex.MALE, force = false))
        assertEquals(1, urls.size)
        online = false
        assertEquals(topics, health.topics(35, Sex.MALE, force = true))
        File(dir, "health-male-35.json").delete()
        assertTrue(runCatching { health.topics(35, Sex.MALE, force = false) }.isFailure)
        online = true
        health.topics(35, Sex.FEMALE, force = false)
        assertTrue(urls.last().endsWith("?age=35&sex=female"))
        assertTrue(File(dir, "health-female-35.json").exists())
    }
}
