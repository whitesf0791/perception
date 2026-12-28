package app.gymlog.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.Profile
import app.gymlog.data.Routine
import app.gymlog.data.RoutineFull
import app.gymlog.data.WeightUnit
import app.gymlog.data.WorkoutFull
import app.gymlog.data.WorkoutItem
import app.gymlog.data.illustrations
import app.gymlog.data.isPair
import app.gymlog.data.programsFor

@Composable
fun WorkoutScreen(
    vm: GymViewModel,
    onAddExercise: (Long) -> Unit,
    onEditRoutine: (Long) -> Unit,
    onOpenExercise: (String) -> Unit,
    onOpenProgram: (String) -> Unit,
    onBuild: () -> Unit,
    onOpenPlan: () -> Unit,
) {
    val active by vm.active.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()
    val workout = active?.value
    when {
        active == null -> Scaffold(topBar = { GymTopBar("Workout") }) { it.hashCode() }
        workout != null -> ActiveWorkout(vm, workout, profile.unit, { onAddExercise(workout.workout.id) }, onOpenExercise)
        else -> StartWorkout(vm, profile, onEditRoutine, onOpenProgram, onBuild, onOpenPlan)
    }
}

@Composable
private fun StartWorkout(
    vm: GymViewModel, profile: Profile,
    onEditRoutine: (Long) -> Unit, onOpenProgram: (String) -> Unit, onBuild: () -> Unit, onOpenPlan: () -> Unit,
) {
    val exercises by vm.exercises.collectAsStateWithLifecycle()
    val routines by vm.routines.collectAsStateWithLifecycle()
    val plan by vm.plan.collectAsStateWithLifecycle()
    var naming by rememberSaveable { mutableStateOf(false) }

    Scaffold(
        topBar = {
            GymTopBar(if (profile.name.isBlank()) "Workout" else "Ready, ${profile.name}")
        },
    ) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Card(
                    onBuild, Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.onPrimary),
                ) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Build me a workout", style = MaterialTheme.typography.titleLarge)
                            Text("Weights and reps suggested for your body, goal and equipment.")
                        }
                        Icon(DumbbellIcon, null, Modifier.padding(start = 12.dp).size(40.dp))
                    }
                }
            }
            plan?.takeIf { !it.used }?.let { plan ->
                item {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp)) {
                            Text("Not started yet: ${plan.name}", style = MaterialTheme.typography.titleMedium)
                            Text(
                                "The workout you built, ${plan.items.size} exercises, about ${plan.minutes} min.",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onOpenPlan) { Text("Open") }
                                TextButton(vm::discardPlan) { Text("Discard") }
                            }
                        }
                    }
                }
            }
            item {
                OutlinedButton({ vm.write { startEmpty() } }, Modifier.fillMaxWidth()) { Text("Start empty workout") }
            }
            item {
                Text("Ready-made", Modifier.heading().padding(top = 12.dp, bottom = 12.dp), style = MaterialTheme.typography.titleLarge)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(programsFor(profile.sex), key = { it.id }) {
                        ProgramCard(it, exercises.orEmpty(), Modifier.width(300.dp).clickable { onOpenProgram(it.id) })
                    }
                }
            }
            item {
                Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("My routines", Modifier.weight(1f).heading(), style = MaterialTheme.typography.titleLarge)
                    TextButton({ naming = true }) { Text("New routine") }
                }
            }
            if (routines?.isEmpty() == true) {
                item {
                    Text(
                        "Save one from the builder or the ready-made list, or create your own.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            items(routines.orEmpty(), key = { it.routine.id }) { routine ->
                RoutineCard(
                    routine,
                    onStart = { vm.write { startRoutine(routine.routine.id) } },
                    onEdit = { onEditRoutine(routine.routine.id) },
                )
            }
        }
    }
    if (naming) {
        NameDialog("New routine", onDismiss = { naming = false }) { vm.write { dao.insertRoutine(Routine(name = it)) } }
    }
}

@Composable
private fun RoutineCard(routine: RoutineFull, onStart: () -> Unit, onEdit: () -> Unit) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text(routine.routine.name, style = MaterialTheme.typography.titleMedium)
            Text(
                routine.items.joinToString("\n") { "${it.item.sets} × ${it.exercise.name}" }
                    .ifEmpty { "No exercises yet" },
                Modifier.padding(vertical = 8.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilledTonalButton(onStart, enabled = routine.unorderedItems.isNotEmpty()) { Text("Start") }
                TextButton(onEdit) {
                    Icon(Icons.Default.Edit, null)
                    Text("Edit", Modifier.padding(start = 8.dp))
                }
            }
        }
    }
}

@Composable
private fun ActiveWorkout(
    vm: GymViewModel,
    workout: WorkoutFull,
    unit: WeightUnit,
    onAddExercise: () -> Unit,
    onOpenExercise: (String) -> Unit,
) {
    val id = workout.workout.id
    var discarding by rememberSaveable { mutableStateOf(false) }
    var finishing by rememberSaveable { mutableStateOf(false) }
    val undone = workout.items.sumOf { it.sets.size } - workout.doneSets
    val next = nextSet(workout)
    val undo = rememberUndo()
    if (workout.items.isNotEmpty()) AskToNotify()
    val list = rememberLazyListState()

    // Follow along: keep the current exercise in view and the screen awake.
    val nextIndex = workout.items.indexOfFirst { it.exercise.id == next?.item?.exercise?.id }
    LaunchedEffect(next?.item?.exercise?.id) {
        if (nextIndex >= 0 && workout.doneSets > 0) list.animateScrollToItem(nextIndex + 1)
    }
    val view = LocalView.current
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }

    Scaffold(
        topBar = {
            GymTopBar(workout.workout.name) {
                IconButton({ discarding = true }) { Icon(Icons.Default.Delete, "Discard workout") }
                Button(
                    onClick = { if (undone > 0) finishing = true else { vm.rest.cancel(); vm.write { finish(id) } } },
                    enabled = workout.doneSets > 0,
                    modifier = Modifier.padding(end = 8.dp),
                ) { Text("Finish") }
            }
        },
        bottomBar = { if (workout.items.isNotEmpty()) GuideBar(vm, workout, next, unit) },
        snackbarHost = { SnackbarHost(undo.host) },
    ) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding(),
            state = list,
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text(
                    "Started ${formatTime(workout.workout.startedAt)}  ·  ${workout.doneSets} of ${workout.doneSets + undone} sets done",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (workout.doneSets == 0 && workout.items.isNotEmpty()) {
                    Text(
                        "Warm up first: 5 minutes of easy movement, then a light set of your first exercise at about half weight.",
                        Modifier.padding(top = 8.dp),
                    )
                }
            }
            items(workout.items, key = { it.exercise.id }) { item ->
                ActiveExerciseCard(vm, workout, item, unit, undo, onOpen = { onOpenExercise(item.exercise.exerciseId) })
            }
            item {
                AddOrReorder(onAddExercise, workout.items.map { it.exercise.id to it.exercise.name }) {
                    vm.write { orderWorkout(it) }
                }
            }
        }
    }
    if (discarding) {
        ConfirmDialog(
            "Discard workout?", "Everything logged in this workout is deleted.", "Discard",
            onDismiss = { discarding = false },
        ) { vm.rest.cancel(); vm.write { dao.deleteWorkout(id) } }
    }
    if (finishing) {
        ConfirmDialog(
            "Finish workout?", "Unchecked sets will not be saved: $undone.", "Finish",
            onDismiss = { finishing = false },
        ) { vm.rest.cancel(); vm.write { finish(id) } }
    }
}

@Composable
private fun ActiveExerciseCard(
    vm: GymViewModel, workout: WorkoutFull, item: WorkoutItem, unit: WeightUnit, undo: Undo, onOpen: () -> Unit,
) {
    val exercise = item.exercise
    val logged by remember(exercise.exerciseId) { vm.dao.loggedSets(exercise.exerciseId) }
        .collectAsStateWithLifecycle(emptyList())
    val last = logged.takeWhile { it.workoutId == logged.first().workoutId }
    var removing by rememberSaveable { mutableStateOf(false) }

    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(start = 16.dp, end = 4.dp, top = 8.dp, bottom = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (exercise.exerciseId in illustrations) {
                    ExerciseThumb(exercise.exerciseId, exercise.muscle, "", 52.dp)
                }
                Column(Modifier.weight(1f).padding(horizontal = 12.dp).clickable(onClick = onOpen)) {
                    Text(exercise.name, style = MaterialTheme.typography.titleMedium)
                    Text(
                        if (last.isEmpty()) exercise.muscle.titled()
                        else "Last: " + last.joinToString(", ") { formatSet(it, unit) },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton({ removing = true }) { Icon(Icons.Default.Delete, "Remove ${exercise.name}") }
            }
            if (isPair(exercise.exerciseId)) PairNote()
            item.sets.forEachIndexed { index, set ->
                // Keyed so removing a row doesn't hand its text to the row below.
                androidx.compose.runtime.key(set.id) {
                    Row(
                        Modifier.padding(top = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text("${index + 1}", Modifier.widthIn(min = 20.dp), style = MaterialTheme.typography.titleSmall)
                        WeightField(set.id, set.weightKg, unit, Modifier.weight(1f), live = true) {
                            vm.write { dao.setWeight(set.id, it) }
                        }
                        CountField(set.id, set.reps, exercise.measure, Modifier.weight(1f), live = true) {
                            vm.write { dao.setReps(set.id, it) }
                        }
                        Checkbox(
                            checked = set.done, enabled = set.reps > 0,
                            onCheckedChange = { done ->
                                if (done) vm.completeSet(workout, set) else vm.write { dao.setDone(set.id, false) }
                            },
                            modifier = Modifier.semantics { contentDescription = "Set ${index + 1} done" },
                        )
                        IconButton({
                            vm.write { dao.deleteSet(set.id) }
                            undo.offer("Set ${index + 1} removed") { vm.write { restoreSet(set) } }
                        }) {
                            Icon(Icons.Default.Close, "Remove set ${index + 1}")
                        }
                    }
                }
            }
            TextButton({ vm.write { addSet(exercise.id) } }) { Text("Add set") }
        }
    }
    if (removing) {
        ConfirmDialog(
            "Remove exercise?", "${exercise.name} and its sets are removed from this workout.", "Remove",
            onDismiss = { removing = false },
        ) { vm.write { dao.deleteWorkoutExercise(exercise.id) } }
    }
}
