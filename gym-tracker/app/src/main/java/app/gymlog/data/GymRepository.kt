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

    suspend fun addCustomExercise(name: String, muscle: String, equipment: String, measure: Measure, pair: Boolean = false) =
        dao.insertExercises(
            listOf(
                Exercise(
                    id = "${if (pair) CUSTOM_PAIR else "custom-"}${UUID.randomUUID()}", name = name, muscle = muscle,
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

    suspend fun orderRoutine(ids: List<Long>) =
        db.withTransaction { ids.forEachIndexed { i, id -> dao.setRoutinePosition(id, i) } }

    suspend fun orderWorkout(ids: List<Long>) =
        db.withTransaction { ids.forEachIndexed { i, id -> dao.setWorkoutPosition(id, i) } }

    /** Changes a set based on what is stored now, so quick repeated taps all count. */
    suspend fun changeSet(id: Long, weight: (Double) -> Double = { it }, reps: (Int) -> Int = { it }) = db.withTransaction {
        val set = dao.getSet(id) ?: return@withTransaction
        dao.setWeight(id, weight(set.weightKg))
        dao.setReps(id, reps(set.reps))
    }

    /** Undoes a removal. Keeps the ID, so the set returns to its place; its exercise may be gone by now. */
    suspend fun restoreSet(set: SetEntry) = db.withTransaction {
        if (dao.hasWorkoutExercise(set.workoutExerciseId)) dao.insertSet(set)
    }

    /** Replaces the contents of a finished workout. Each row comes with its sets as reps to weight. */
    suspend fun rewriteWorkout(id: Long, name: String, rows: List<Pair<WorkoutExercise, List<Pair<Int, Double>>>>) =
        db.withTransaction {
            if (rows.isEmpty() || dao.getWorkout(id)?.workout?.finishedAt == null) return@withTransaction
            dao.renameWorkout(id, name)
            dao.deleteWorkoutExercises(id)
            insertRows(id, rows)
        }

    private suspend fun insertRows(workoutId: Long, rows: List<Pair<WorkoutExercise, List<Pair<Int, Double>>>>) =
        rows.forEachIndexed { i, (exercise, sets) ->
            val row = dao.insertWorkoutExercise(exercise.copy(id = 0, workoutId = workoutId, position = i))
            sets.forEach { (reps, kg) ->
                dao.insertSet(SetEntry(workoutExerciseId = row, reps = reps, weightKg = kg, done = true))
            }
        }

    // Backup

    suspend fun export(profile: Profile): Backup = db.withTransaction {
        val exercises = dao.exercises().first()
        Backup(
            profile = profile,
            favorites = exercises.filter { it.favorite }.map { it.id },
            customExercises = exercises.filter { it.custom },
            routines = dao.routines().first().map { it.toBackup() },
            workouts = dao.history().first().map { w ->
                BackupWorkout(
                    w.workout.name, w.workout.startedAt, w.workout.finishedAt!!,
                    w.items.map { item ->
                        val e = item.exercise
                        BackupExercise(
                            e.exerciseId, e.name, e.muscle, e.measure,
                            item.sets.filter { it.done }.map { BackupSet(it.reps, it.weightKg) },
                        )
                    }.filter { it.sets.isNotEmpty() },
                )
            },
        )
    }

    /**
     * Adds what the backup has and the phone doesn't. Nothing already here is changed or removed,
     * so importing the same file twice is harmless. Returns how many workouts and routines were added.
     */
    suspend fun import(backup: Backup): Pair<Int, Int> {
        seedExercises()
        return db.withTransaction {
            dao.insertExercises(backup.customExercises)
            backup.favorites.forEach { dao.setFavorite(it, true) }
            val known = dao.exercises().first().map { it.id }.toSet()

            val present = dao.routines().first().map { it.toBackup() }.toMutableSet()
            val routines = backup.routines.map { r -> r.copy(items = r.items.filter { it.exerciseId in known }) }
                .filter(present::add)
            routines.forEach { saveTargets(it.name, it.items) }

            val started = dao.history().first().map { it.workout.startedAt }.toMutableSet()
            val workouts = backup.workouts.filter { w -> w.exercises.any { it.sets.isNotEmpty() } && started.add(w.startedAt) }
            workouts.forEach { w ->
                val id = dao.insertWorkout(Workout(name = w.name, startedAt = w.startedAt, finishedAt = w.finishedAt))
                insertRows(
                    id,
                    w.exercises.filter { it.sets.isNotEmpty() }.map { e ->
                        WorkoutExercise(
                            workoutId = id, exerciseId = e.exerciseId, name = e.name, muscle = e.muscle,
                            measure = e.measure, position = 0,
                        ) to e.sets.map { it.reps to it.weightKg }
                    },
                )
            }
            workouts.size to routines.size
        }
    }

    private fun RoutineFull.toBackup() = BackupRoutine(
        routine.name, items.map { Target(it.item.exerciseId, it.item.sets, it.item.reps, it.item.weightKg) },
    )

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
