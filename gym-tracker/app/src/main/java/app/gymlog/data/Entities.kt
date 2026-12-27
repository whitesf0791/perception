package app.gymlog.data

import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import androidx.room.Relation

/** What the "reps" number of a set counts. */
enum class Measure(val label: String) { REPS("Reps"), SECONDS("Secs"), MINUTES("Mins") }

@Entity(tableName = "exercises")
data class Exercise(
    @PrimaryKey val id: String,
    val name: String,
    val muscle: String,
    val secondaryMuscles: String,
    val equipment: String,
    val level: String,
    val category: String,
    val instructions: String,
    val measure: Measure,
    val custom: Boolean = false,
    val favorite: Boolean = false,
)

@Entity(tableName = "routines")
data class Routine(@PrimaryKey(autoGenerate = true) val id: Long = 0, val name: String)

@Entity(
    tableName = "routine_exercises",
    foreignKeys = [
        ForeignKey(Routine::class, ["id"], ["routineId"], onDelete = ForeignKey.CASCADE),
        ForeignKey(Exercise::class, ["id"], ["exerciseId"], onDelete = ForeignKey.CASCADE),
    ],
    indices = [Index("routineId"), Index("exerciseId")],
)
data class RoutineExercise(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val routineId: Long,
    val exerciseId: String,
    val position: Int,
    val sets: Int,
    val reps: Int,
    val weightKg: Double,
)

/** A workout is in progress while [finishedAt] is null. */
@Entity(tableName = "workouts")
data class Workout(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val startedAt: Long,
    val finishedAt: Long? = null,
)

/** Name, muscle and measure are copied so history survives deletion of a custom exercise. */
@Entity(
    tableName = "workout_exercises",
    foreignKeys = [ForeignKey(Workout::class, ["id"], ["workoutId"], onDelete = ForeignKey.CASCADE)],
    indices = [Index("workoutId"), Index("exerciseId")],
)
data class WorkoutExercise(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val workoutId: Long,
    val exerciseId: String,
    val name: String,
    val muscle: String,
    val measure: Measure,
    val position: Int,
)

@Entity(
    tableName = "sets",
    foreignKeys = [
        ForeignKey(WorkoutExercise::class, ["id"], ["workoutExerciseId"], onDelete = ForeignKey.CASCADE),
    ],
    indices = [Index("workoutExerciseId")],
)
data class SetEntry(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val workoutExerciseId: Long,
    val reps: Int,
    val weightKg: Double,
    val done: Boolean = false,
)

data class RoutineItem(
    @Embedded val item: RoutineExercise,
    @Relation(parentColumn = "exerciseId", entityColumn = "id") val exercise: Exercise,
)

data class RoutineFull(
    @Embedded val routine: Routine,
    @Relation(entity = RoutineExercise::class, parentColumn = "id", entityColumn = "routineId")
    val unorderedItems: List<RoutineItem>,
) {
    val items get() = unorderedItems.sortedBy { it.item.position }
}

data class WorkoutItem(
    @Embedded val exercise: WorkoutExercise,
    @Relation(parentColumn = "id", entityColumn = "workoutExerciseId")
    val unorderedSets: List<SetEntry>,
) {
    val sets get() = unorderedSets.sortedBy { it.id }
}

data class WorkoutFull(
    @Embedded val workout: Workout,
    @Relation(entity = WorkoutExercise::class, parentColumn = "id", entityColumn = "workoutId")
    val unorderedItems: List<WorkoutItem>,
) {
    val items get() = unorderedItems.sortedBy { it.exercise.position }
    val doneSets get() = unorderedItems.sumOf { item -> item.unorderedSets.count { it.done } }

    /** Total load moved: weight x reps over completed, rep-counted sets, counting both weights of a pair. */
    val volumeKg
        get() = unorderedItems.filter { it.exercise.measure == Measure.REPS }
            .sumOf { item ->
                val weights = if (isPair(item.exercise.exerciseId)) 2 else 1
                item.unorderedSets.filter { it.done }.sumOf { it.reps * it.weightKg * weights }
            }
}

/** One completed set from a finished workout. */
data class LoggedSet(
    val workoutId: Long,
    val startedAt: Long,
    val measure: Measure,
    val reps: Int,
    val weightKg: Double,
)
