package app.gymlog.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
interface GymDao {
    // Exercises
    @Query("SELECT * FROM exercises ORDER BY name COLLATE NOCASE")
    fun exercises(): Flow<List<Exercise>>

    @Query("SELECT * FROM exercises WHERE id = :id")
    fun exercise(id: String): Flow<Exercise?>

    @Query("SELECT * FROM exercises WHERE id = :id")
    suspend fun getExercise(id: String): Exercise?

    @Query("SELECT COUNT(*) FROM exercises WHERE custom = 0")
    suspend fun bundledCount(): Int

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertExercises(items: List<Exercise>)

    @Query("UPDATE exercises SET favorite = :favorite WHERE id = :id")
    suspend fun setFavorite(id: String, favorite: Boolean)

    @Query("DELETE FROM exercises WHERE id = :id AND custom = 1")
    suspend fun deleteCustomExercise(id: String)

    @Query(
        """SELECT w.id AS workoutId, w.startedAt, we.measure, s.reps, s.weightKg
           FROM sets s JOIN workout_exercises we ON we.id = s.workoutExerciseId
           JOIN workouts w ON w.id = we.workoutId
           WHERE we.exerciseId = :exerciseId AND w.finishedAt IS NOT NULL AND s.done = 1
           ORDER BY w.startedAt DESC, w.id DESC, we.position, s.id""",
    )
    fun loggedSets(exerciseId: String): Flow<List<LoggedSet>>

    // Routines
    @Transaction
    @Query("SELECT * FROM routines ORDER BY id")
    fun routines(): Flow<List<RoutineFull>>

    @Transaction
    @Query("SELECT * FROM routines WHERE id = :id")
    fun routine(id: Long): Flow<RoutineFull?>

    @Transaction
    @Query("SELECT * FROM routines WHERE id = :id")
    suspend fun getRoutine(id: Long): RoutineFull?

    @Insert
    suspend fun insertRoutine(routine: Routine): Long

    @Query("UPDATE routines SET name = :name WHERE id = :id")
    suspend fun renameRoutine(id: Long, name: String)

    @Query("UPDATE workouts SET name = :name WHERE id = :id")
    suspend fun renameWorkout(id: Long, name: String)

    @Query("DELETE FROM workout_exercises WHERE workoutId = :workoutId")
    suspend fun deleteWorkoutExercises(workoutId: Long)

    @Query("DELETE FROM routines WHERE id = :id")
    suspend fun deleteRoutine(id: Long)

    @Insert
    suspend fun insertRoutineExercise(item: RoutineExercise): Long

    @Query("SELECT COALESCE(MAX(position), -1) + 1 FROM routine_exercises WHERE routineId = :routineId")
    suspend fun nextRoutinePosition(routineId: Long): Int

    @Query("UPDATE routine_exercises SET sets = :sets WHERE id = :id")
    suspend fun setRoutineSets(id: Long, sets: Int)

    @Query("UPDATE routine_exercises SET reps = :reps WHERE id = :id")
    suspend fun setRoutineReps(id: Long, reps: Int)

    @Query("UPDATE routine_exercises SET weightKg = :weightKg WHERE id = :id")
    suspend fun setRoutineWeight(id: Long, weightKg: Double)

    @Query("UPDATE routine_exercises SET position = :position WHERE id = :id")
    suspend fun setRoutinePosition(id: Long, position: Int)

    @Query("UPDATE workout_exercises SET position = :position WHERE id = :id")
    suspend fun setWorkoutPosition(id: Long, position: Int)

    @Query("SELECT * FROM sets WHERE id = :id")
    suspend fun getSet(id: Long): SetEntry?

    @Query("DELETE FROM routine_exercises WHERE id = :id")
    suspend fun deleteRoutineExercise(id: Long)

    // Workouts
    @Transaction
    @Query("SELECT * FROM workouts WHERE finishedAt IS NULL ORDER BY id DESC LIMIT 1")
    fun activeWorkout(): Flow<WorkoutFull?>

    @Query("SELECT id FROM workouts WHERE finishedAt IS NULL LIMIT 1")
    suspend fun activeWorkoutId(): Long?

    @Transaction
    @Query("SELECT * FROM workouts WHERE finishedAt IS NOT NULL ORDER BY startedAt DESC, id DESC")
    fun history(): Flow<List<WorkoutFull>>

    @Transaction
    @Query("SELECT * FROM workouts WHERE id = :id")
    fun workout(id: Long): Flow<WorkoutFull?>

    @Transaction
    @Query("SELECT * FROM workouts WHERE id = :id")
    suspend fun getWorkout(id: Long): WorkoutFull?

    @Insert
    suspend fun insertWorkout(workout: Workout): Long

    @Query("UPDATE workouts SET finishedAt = :at WHERE id = :id")
    suspend fun setFinished(id: Long, at: Long)

    @Query("DELETE FROM workouts WHERE id = :id")
    suspend fun deleteWorkout(id: Long)

    @Insert
    suspend fun insertWorkoutExercise(item: WorkoutExercise): Long

    @Query("SELECT COALESCE(MAX(position), -1) + 1 FROM workout_exercises WHERE workoutId = :workoutId")
    suspend fun nextWorkoutPosition(workoutId: Long): Int

    @Query("DELETE FROM workout_exercises WHERE id = :id")
    suspend fun deleteWorkoutExercise(id: Long)

    @Insert
    suspend fun insertSet(set: SetEntry): Long

    @Query("SELECT EXISTS(SELECT 1 FROM workout_exercises WHERE id = :id)")
    suspend fun hasWorkoutExercise(id: Long): Boolean

    @Query("SELECT * FROM sets WHERE workoutExerciseId = :workoutExerciseId ORDER BY id DESC LIMIT 1")
    suspend fun lastSet(workoutExerciseId: Long): SetEntry?

    /** A set with nothing counted cannot stay ticked off. */
    @Query("UPDATE sets SET reps = :reps, done = done AND :reps > 0 WHERE id = :id")
    suspend fun setReps(id: Long, reps: Int)

    @Query("UPDATE sets SET weightKg = :weightKg WHERE id = :id")
    suspend fun setWeight(id: Long, weightKg: Double)

    @Query("UPDATE sets SET done = :done WHERE id = :id AND (reps > 0 OR NOT :done)")
    suspend fun setDone(id: Long, done: Boolean)

    @Query("DELETE FROM sets WHERE id = :id")
    suspend fun deleteSet(id: Long)

    @Query(
        """DELETE FROM sets WHERE done = 0 AND workoutExerciseId IN
           (SELECT id FROM workout_exercises WHERE workoutId = :workoutId)""",
    )
    suspend fun deleteUndoneSets(workoutId: Long)

    @Query(
        """DELETE FROM workout_exercises WHERE workoutId = :workoutId
           AND id NOT IN (SELECT workoutExerciseId FROM sets)""",
    )
    suspend fun deleteEmptyExercises(workoutId: Long)
}

@Database(
    entities = [
        Exercise::class, Routine::class, RoutineExercise::class,
        Workout::class, WorkoutExercise::class, SetEntry::class,
    ],
    version = 1,
)
abstract class GymDatabase : RoomDatabase() {
    abstract fun dao(): GymDao
}
