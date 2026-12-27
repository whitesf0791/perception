package app.gymlog.data

import android.content.Context
import androidx.room.withTransaction
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** What to do for one exercise, before it becomes a routine or a workout. */
data class Target(val exerciseId: String, val sets: Int, val reps: Int, val weightKg: Double)

class GymRepository(private val context: Context, private val db: GymDatabase) {
    val dao = db.dao()

    /** Loads the bundled exercise database on first launch. */
    suspend fun seedExercises() = withContext(Dispatchers.IO) {
        if (dao.bundledCount() > 0) return@withContext
        val json = context.assets.open("exercises.json").bufferedReader().use { it.readText() }
        dao.insertExercises(parseExercises(json))
    }

    suspend fun addCustomExercise(name: String, muscle: String, equipment: String, measure: Measure) =
        dao.insertExercises(
            listOf(
                Exercise(
                    id = "custom-${UUID.randomUUID()}", name = name, muscle = muscle,
                    secondaryMuscles = "", equipment = equipment, level = "", category = "custom",
                    instructions = "", measure = measure, custom = true,
                ),
            ),
        )

    // Routines

    suspend fun addToRoutine(routineId: Long, exerciseId: String) = db.withTransaction {
        val last = dao.loggedSets(exerciseId).first().firstOrNull()
        val exercise = dao.getExercise(exerciseId) ?: return@withTransaction
        dao.insertRoutineExercise(
            RoutineExercise(
                routineId = routineId, exerciseId = exerciseId,
                position = dao.nextRoutinePosition(routineId),
                sets = 3, reps = last?.reps ?: defaultCount(exercise.measure),
                weightKg = last?.weightKg ?: 0.0,
            ),
        )
    }

    /** Turns a logged workout into a routine. Exercises deleted since then are skipped. */
    suspend fun saveAsRoutine(workoutId: Long) = db.withTransaction {
        val source = dao.getWorkout(workoutId) ?: return@withTransaction
        val routineId = dao.insertRoutine(Routine(name = source.workout.name))
        source.items.filter { dao.getExercise(it.exercise.exerciseId) != null }.forEachIndexed { i, item ->
            val top = item.sets.maxWith(compareBy({ it.weightKg }, { it.reps }))
            dao.insertRoutineExercise(
                RoutineExercise(
                    routineId = routineId, exerciseId = item.exercise.exerciseId, position = i,
                    sets = item.sets.size, reps = top.reps, weightKg = top.weightKg,
                ),
            )
        }
    }

    // Ready-made programs and generated plans

    /** Ready-made weights come from the last time each exercise was logged. */
    suspend fun targets(program: Program) =
        program.items.map { Target(it.exerciseId, it.sets, it.count, lastWeight(it.exerciseId)) }

    /** The most recent session of each exercise the generator knows. */
    suspend fun lastSessions(): Map<String, List<LoggedSet>> = generatorExerciseIds.associateWith { id ->
        val logged = dao.loggedSets(id).first()
        logged.takeWhile { it.workoutId == logged.first().workoutId }
    }

    suspend fun saveTargets(name: String, targets: List<Target>) = db.withTransaction {
        val routineId = dao.insertRoutine(Routine(name = name))
        targets.forEachIndexed { i, item ->
            dao.insertRoutineExercise(
                RoutineExercise(
                    routineId = routineId, exerciseId = item.exerciseId, position = i,
                    sets = item.sets, reps = item.reps, weightKg = item.weightKg,
                ),
            )
        }
    }

    suspend fun startTargets(name: String, targets: List<Target>) = start(name) { workoutId ->
        targets.forEachIndexed { i, item ->
            val exercise = checkNotNull(dao.getExercise(item.exerciseId))
            val id = dao.insertWorkoutExercise(exercise.toWorkoutExercise(workoutId, i))
            repeat(item.sets) {
                dao.insertSet(SetEntry(workoutExerciseId = id, reps = item.reps, weightKg = item.weightKg))
            }
        }
    }

    private suspend fun lastWeight(exerciseId: String) =
        dao.loggedSets(exerciseId).first().firstOrNull()?.weightKg ?: 0.0

    // Workouts. Only one can be in progress; starting another is a no-op.

    suspend fun startEmpty() = start("Workout") {}

    suspend fun startRoutine(routineId: Long) = db.withTransaction {
        val routine = dao.getRoutine(routineId) ?: return@withTransaction
        start(routine.routine.name) { workoutId ->
            routine.items.forEachIndexed { i, (item, exercise) ->
                val id = dao.insertWorkoutExercise(exercise.toWorkoutExercise(workoutId, i))
                repeat(item.sets) {
                    dao.insertSet(SetEntry(workoutExerciseId = id, reps = item.reps, weightKg = item.weightKg))
                }
            }
        }
    }

    suspend fun repeatWorkout(sourceId: Long) = db.withTransaction {
        val source = dao.getWorkout(sourceId) ?: return@withTransaction
        start(source.workout.name) { workoutId ->
            source.items.forEach { item ->
                val id = dao.insertWorkoutExercise(item.exercise.copy(id = 0, workoutId = workoutId))
                item.sets.forEach { dao.insertSet(it.copy(id = 0, workoutExerciseId = id, done = false)) }
            }
        }
    }

    private suspend fun start(name: String, fill: suspend (Long) -> Unit) = db.withTransaction {
        if (dao.activeWorkoutId() != null) return@withTransaction
        fill(dao.insertWorkout(Workout(name = name, startedAt = System.currentTimeMillis())))
    }

    /** Adds an exercise prefilled with the sets from the last time it was done. */
    suspend fun addToWorkout(workoutId: Long, exerciseId: String) = db.withTransaction {
        val exercise = dao.getExercise(exerciseId) ?: return@withTransaction
        val logged = dao.loggedSets(exerciseId).first()
        val last = logged.takeWhile { it.workoutId == logged.first().workoutId }
        val id = dao.insertWorkoutExercise(
            exercise.toWorkoutExercise(workoutId, dao.nextWorkoutPosition(workoutId)),
        )
        if (last.isEmpty()) {
            repeat(3) {
                dao.insertSet(
                    SetEntry(workoutExerciseId = id, reps = defaultCount(exercise.measure), weightKg = 0.0),
                )
            }
        } else {
            last.forEach {
                dao.insertSet(SetEntry(workoutExerciseId = id, reps = it.reps, weightKg = it.weightKg))
            }
        }
    }

    suspend fun addSet(workoutExerciseId: Long) = db.withTransaction {
        val last = dao.lastSet(workoutExerciseId)
        dao.insertSet(
            SetEntry(
                workoutExerciseId = workoutExerciseId,
                reps = last?.reps ?: 10, weightKg = last?.weightKg ?: 0.0,
            ),
        )
    }

    /** Keeps only completed sets. */
    suspend fun finish(workoutId: Long) = db.withTransaction {
        dao.deleteUndoneSets(workoutId)
        dao.deleteEmptyExercises(workoutId)
        dao.setFinished(workoutId, System.currentTimeMillis())
    }

    private fun Exercise.toWorkoutExercise(workoutId: Long, position: Int) = WorkoutExercise(
        workoutId = workoutId, exerciseId = id, name = name, muscle = muscle,
        measure = measure, position = position,
    )

    private fun defaultCount(measure: Measure) = if (measure == Measure.SECONDS) 30 else 10
}

fun parseExercises(json: String): List<Exercise> {
    val array = JSONArray(json)
    return List(array.length()) { i ->
        val o = array.getJSONObject(i)
        val category = o.text("category")
        Exercise(
            id = o.getString("id"),
            name = o.getString("name"),
            muscle = o.getJSONArray("primaryMuscles").getString(0),
            secondaryMuscles = (o.strings("primaryMuscles").drop(1) + o.strings("secondaryMuscles"))
                .joinToString(", "),
            equipment = o.text("equipment"),
            level = o.text("level"),
            category = category,
            instructions = o.strings("instructions").joinToString("\n"),
            measure = when {
                category == "cardio" -> Measure.MINUTES
                category == "stretching" || o.text("force") == "static" -> Measure.SECONDS
                else -> Measure.REPS
            },
        )
    }
}

private fun JSONObject.text(key: String) = if (isNull(key)) "" else getString(key)
private fun JSONObject.strings(key: String) =
    optJSONArray(key)?.let { a -> List(a.length()) { a.getString(it) } }.orEmpty()
