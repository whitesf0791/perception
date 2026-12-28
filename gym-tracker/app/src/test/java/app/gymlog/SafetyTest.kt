package app.gymlog

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import app.gymlog.data.Backup
import app.gymlog.data.BackupException
import app.gymlog.data.Experience
import app.gymlog.data.Gear
import app.gymlog.data.Goal
import app.gymlog.data.GymDatabase
import app.gymlog.data.GymRepository
import app.gymlog.data.Measure
import app.gymlog.data.MuscleGroup
import app.gymlog.data.PlanRequest
import app.gymlog.data.PlanStore
import app.gymlog.data.Profile
import app.gymlog.data.RestTimer
import app.gymlog.data.ProfileStore
import app.gymlog.data.Sex
import app.gymlog.data.Target
import app.gymlog.data.WeightUnit
import app.gymlog.data.generatePlan
import app.gymlog.data.isPair
import app.gymlog.data.parseExercises
import app.gymlog.data.readBackup
import app.gymlog.data.writeBackup
import app.gymlog.ui.addCount
import app.gymlog.ui.addWeight
import app.gymlog.ui.rows
import app.gymlog.ui.toDraft
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager
import kotlin.math.pow

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class SafetyTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val press = "Dumbbell_Bench_Press"

    private fun repo() = GymRepository(context, Room.inMemoryDatabaseBuilder(context, GymDatabase::class.java).build())
        .also { runBlocking { it.seedExercises() } }

    /** One finished workout: two sets of 20 kg dumbbells for 10. */
    private suspend fun GymRepository.logOne() {
        startEmpty()
        val id = dao.activeWorkout().first()!!.workout.id
        addToWorkout(id, press)
        dao.activeWorkout().first()!!.items[0].sets.take(2).forEach {
            dao.setWeight(it.id, 20.0); dao.setReps(it.id, 10); dao.setDone(it.id, true)
        }
        finish(id)
    }

    private suspend fun GymRepository.summary() = dao.history().first().map { w ->
        w.workout.copy(id = 0) to w.items.map { i -> i.exercise.copy(id = 0, workoutId = 0) to i.sets.map { it.reps to it.weightKg } }
    }

    @Test fun `a backup restores everything on another phone, and twice changes nothing`() = runBlocking {
        val profile = Profile("Sam", 1990, WeightUnit.KG, 180.5, 82.25, Experience.entries.last(), Sex.FEMALE)
        val old = repo()
        old.logOne()
        old.addCustomExercise("Suitcase press", "chest", "dumbbell", Measure.REPS, pair = true)
        val custom = old.dao.exercises().first().single { it.custom }
        old.saveTargets("Push", listOf(Target(press, 3, 10, 22.5), Target(custom.id, 2, 12, 0.0)))
        old.dao.setFavorite(press, true)
        old.startEmpty()

        val text = writeBackup(old.export(profile))
        val backup = readBackup(text)
        assertEquals(profile, backup.profile)
        val new = repo()
        assertEquals(1 to 1, new.import(backup))
        assertEquals(old.summary(), new.summary())
        assertNull(new.dao.activeWorkout().first())
        assertEquals(old.dao.exercises().first().toSet(), new.dao.exercises().first().toSet())
        assertEquals(text, writeBackup(new.export(profile)))

        assertEquals(0 to 0, new.import(backup))
        assertEquals(0 to 0, old.import(backup))
        assertNotNull(old.dao.activeWorkout().first())
    }

    @Test fun `bad files are refused with a reason`() {
        fun reason(text: String) = assertThrows(BackupException::class.java) { readBackup(text) }.message!!
        assertTrue("isn't a Gym Log" in reason("hello"))
        assertTrue("isn't a Gym Log" in reason("{}"))
        assertTrue("newer version" in reason("""{"app":"gymlog","version":99}"""))
        assertTrue("damaged" in reason("""{"app":"gymlog","version":1}"""))
        val good = writeBackup(Backup(Profile("", null, WeightUnit.LB), emptyList(), emptyList(), emptyList(), emptyList()))
        readBackup(good)
        assertTrue("damaged" in reason(good.replace("\"LB\"", "\"STONE\"").replace("\"KG\"", "\"STONE\"")))
    }

    @Test fun `profiles and backups from before the sex setting stay male, new ones are asked`() {
        assertNull(ProfileStore(context).profile.value.sex)
        val prefs = context.getSharedPreferences("profile", Context.MODE_PRIVATE)
        prefs.edit().putString("name", "").commit()
        assertEquals(Sex.MALE, ProfileStore(context).profile.value.sex)
        for (sex in listOf(Sex.FEMALE, null)) {
            val store = ProfileStore(context)
            store.save(store.profile.value.copy(sex = sex))
            assertEquals(sex, ProfileStore(context).profile.value.sex)
            val file = writeBackup(Backup(store.profile.value, emptyList(), emptyList(), emptyList(), emptyList()))
            assertEquals(sex, readBackup(file).profile.sex)
            assertEquals(Sex.MALE, readBackup(file.replace("\"sex\"", "\"other\"")).profile.sex)
        }
    }

    @Test fun `exercises keep a new order and later additions go last`() = runBlocking {
        val repo = repo()
        val ids = listOf(press, "Barbell_Squat", "Plank")
        repo.saveTargets("R", ids.map { Target(it, 3, 10, 0.0) })
        suspend fun routine() = repo.dao.routines().first().single()
        repo.orderRoutine(routine().items.map { it.item.id }.reversed())
        assertEquals(ids.reversed(), routine().items.map { it.item.exerciseId })
        repo.addToRoutine(routine().routine.id, "Pushups")
        assertEquals(ids.reversed() + "Pushups", routine().items.map { it.item.exerciseId })

        repo.startRoutine(routine().routine.id)
        suspend fun active() = repo.dao.activeWorkout().first()!!
        repo.orderWorkout(active().items.map { it.exercise.id }.let { it.drop(1) + it.first() })
        assertEquals(listOf("Barbell_Squat", press, "Pushups", "Plank"), active().items.map { it.exercise.exerciseId })
    }

    @Test fun `a built workout survives a restart, and a damaged one is ignored`() {
        val request = PlanRequest(
            170.0, 70.0, null, Experience.SOME, Goal.STRENGTH, setOf(MuscleGroup.LEGS, MuscleGroup.CORE), Gear.entries.toSet(), 45,
            WeightUnit.LB, Sex.FEMALE,
        )
        for (plan in listOf(generatePlan(request, emptyMap(), 2), generatePlan(request.copy(age = 40, gear = emptySet()), emptyMap()).copy(used = true))) {
            PlanStore(context).save(plan)
            assertEquals(plan, PlanStore(context).load())
        }
        context.getSharedPreferences("plan", Context.MODE_PRIVATE).edit().putString("plan", "{\"items\":[]}").commit()
        assertNull(PlanStore(context).load())
        PlanStore(context).save(null)
        assertNull(PlanStore(context).load())
    }

    @Test fun `weight steps stay exact in either unit`() {
        var kg = WeightUnit.LB.toKg(132.5)
        repeat(200) { kg = addWeight(kg, 5.0, WeightUnit.LB) }
        repeat(200) { kg = addWeight(kg, -5.0, WeightUnit.LB) }
        assertEquals("132.5", WeightUnit.LB.format(kg))
        assertEquals(0.0, addWeight(1.0, -2.5, WeightUnit.KG), 0.0)
        assertEquals(1, addCount(3, -5))
    }

    @Test fun `setup is only for phones where the app was never used`() {
        assertFalse(ProfileStore(context).setupDone.value)
        ProfileStore(context).finishSetup()
        assertTrue(ProfileStore(context).setupDone.value)
        val prefs = context.getSharedPreferences("profile", Context.MODE_PRIVATE)
        prefs.edit().clear().putString("name", "").commit()
        assertTrue(ProfileStore(context).setupDone.value)
    }

    @Test @Config(qualifiers = "night") fun `starting in dark mode has a dark background`() =
        assertEquals(0xFF0F1220.toInt(), context.getColor(R.color.window_background))

    @Test fun `a pair counts both weights`() = runBlocking {
        val repo = repo()
        repo.logOne()
        assertEquals(800.0, repo.dao.history().first().single().volumeKg, 0.001)
        assertFalse(isPair("One-Arm_Dumbbell_Row"))
        val ids = parseExercises(context.assets.open("exercises.json").bufferedReader().readText()).map { it.id }.toSet()
        val listed = Class.forName("app.gymlog.data.PairsKt").getDeclaredField("pairs").apply { isAccessible = true }.get(null) as Set<*>
        assertEquals(emptySet<Any?>(), listed - ids)
    }

    @Test fun `editing a finished workout rewrites its sets, and undo survives a removed exercise`() = runBlocking {
        val repo = repo()
        repo.logOne()
        val before = repo.dao.history().first().single()
        val draft = before.toDraft()
        val fixed = draft.copy(name = "Fixed", exercises = draft.exercises.map { e ->
            e.copy(sets = listOf(e.sets[0].copy(reps = 12, weightKg = 25.0), e.sets[1].copy(reps = 0)))
        })
        repo.rewriteWorkout(before.workout.id, fixed.name, fixed.rows())
        val after = repo.dao.history().first().single()
        assertEquals(before.workout.copy(name = "Fixed"), after.workout)
        assertEquals(listOf(12 to 25.0), after.items.single().sets.map { it.reps to it.weightKg })
        assertEquals(25.0, repo.dao.loggedSets(press).first().single().weightKg, 0.0)

        repo.startEmpty()
        val id = repo.dao.activeWorkout().first()!!.workout.id
        repo.addToWorkout(id, press)
        val item = repo.dao.activeWorkout().first()!!.items[0]
        repo.dao.deleteSet(item.sets[0].id)
        repo.restoreSet(item.sets[0])
        assertEquals(item.sets, repo.dao.activeWorkout().first()!!.items[0].sets)
        repo.dao.deleteWorkoutExercise(item.exercise.id)
        repo.restoreSet(item.sets[0])
        assertTrue(repo.dao.activeWorkout().first()!!.items.isEmpty())
    }

    @Test fun `the rest timer survives a restart and announces its end once`() {
        shadowOf(context as android.app.Application).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
        val alarms = shadowOf(context.getSystemService(AlarmManager::class.java))
        val notifications = shadowOf(context.getSystemService(NotificationManager::class.java))
        fun title() = notifications.allNotifications.singleOrNull()?.extras?.getString(Notification.EXTRA_TITLE)

        // Even where exact alarms are switched off there must be an alarm.
        RestTimer(context).start(60, "")
        assertNull(alarms.scheduledAlarms.single().alarmClockInfo)
        ShadowAlarmManager.setCanScheduleExactAlarms(true)

        val timer = RestTimer(context)
        timer.start(90, "Next: Squat")
        val end = timer.until.value!!
        assertEquals("Resting", title())
        assertEquals(end, alarms.scheduledAlarms.single().alarmClockInfo!!.triggerTime)
        timer.extend(30)
        assertEquals(end + 30_000, alarms.scheduledAlarms.single().alarmClockInfo!!.triggerTime)
        // The alarm set before extending must not end the rest early.
        timer.finish()
        assertEquals("Resting", title())

        val reopened = RestTimer(context)
        assertEquals(end + 30_000, reopened.until.value)
        reopened.cancel()
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertNull(title())
        reopened.finish()
        assertNull(title())

        reopened.start(0, "Next: Squat")
        reopened.finish()
        assertEquals("Rest over", title())
        assertNull(reopened.until.value)
    }

    @Test fun `muscle colors are readable on their own tint`() {
        fun light(c: List<Double>) = c.map { if (it <= .03928) it / 12.92 else ((it + .055) / 1.055).pow(2.4) }
            .let { (r, g, b) -> .2126 * r + .7152 * g + .0722 * b }
        fun rgb(c: Long) = listOf(16, 8, 0).map { (c shr it and 0xFF) / 255.0 }
        fun contrast(text: Long, page: Long): Double {
            val tint = rgb(text).zip(rgb(page)) { t, p -> t * .2 + p * .8 }
            val (low, high) = listOf(light(rgb(text)), light(tint)).sorted()
            return (high + .05) / (low + .05)
        }
        MuscleGroup.entries.forEach {
            assertTrue(it.name, contrast(it.light, 0xFFF7F8FF) >= 4.5)
            assertTrue(it.name, contrast(it.dark, 0xFF0F1220) >= 4.5)
        }
    }
}
