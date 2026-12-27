package app.gymlog.ui

import app.gymlog.data.Exercise
import app.gymlog.data.Measure
import app.gymlog.data.WorkoutExercise
import app.gymlog.data.WorkoutFull
import java.util.concurrent.atomic.AtomicLong

// Negative, so they never match a stored row's ID.
private val keys = AtomicLong()
fun newDraftKey() = keys.decrementAndGet()

data class DraftSet(val key: Long, val reps: Int, val weightKg: Double)

data class DraftExercise(
    val key: Long, val exerciseId: String, val name: String, val muscle: String, val measure: Measure,
    val sets: List<DraftSet>,
)

data class WorkoutDraft(val workoutId: Long, val name: String, val exercises: List<DraftExercise>, val changed: Boolean = false)

fun WorkoutFull.toDraft() = WorkoutDraft(
    workout.id, workout.name,
    items.map { item ->
        val e = item.exercise
        DraftExercise(e.id, e.exerciseId, e.name, e.muscle, e.measure, item.sets.map { DraftSet(it.id, it.reps, it.weightKg) })
    },
)

fun Exercise.toDraft() =
    DraftExercise(newDraftKey(), id, name, muscle, measure, listOf(DraftSet(newDraftKey(), 10, 0.0)))

/** The rows to store, with their completed sets. */
fun WorkoutDraft.rows() = exercises.map { e ->
    WorkoutExercise(
        workoutId = workoutId, exerciseId = e.exerciseId, name = e.name, muscle = e.muscle, measure = e.measure, position = 0,
    ) to e.sets.filter { it.reps > 0 }.map { it.reps to it.weightKg }
}.filter { it.second.isNotEmpty() }
