package app.gymlog.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.Card
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.Exercise
import app.gymlog.data.RoutineItem
import app.gymlog.data.WeightUnit
import app.gymlog.data.isPair

@Composable
fun RoutineScreen(vm: GymViewModel, id: Long, onBack: () -> Unit, onAddExercise: () -> Unit) {
    val routine by remember(id) { vm.dao.routine(id) }.collectAsStateWithLifecycle(null)
    val profile by vm.profile.collectAsStateWithLifecycle()
    val undo = rememberUndo()
    var renaming by rememberSaveable { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf(false) }

    Scaffold(
        snackbarHost = { SnackbarHost(undo.host) },
        topBar = {
            GymTopBar(routine?.routine?.name.orEmpty(), onBack) {
                IconButton({ renaming = true }) { Icon(Icons.Default.Edit, "Rename routine") }
                IconButton({ deleting = true }) { Icon(Icons.Default.Delete, "Delete routine") }
            }
        },
    ) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding).imePadding(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(routine?.items.orEmpty(), key = { it.item.id }) { RoutineExerciseCard(vm, it, profile.unit, undo) }
            item {
                OutlinedButton(onAddExercise, Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.Add, null)
                    Text("Add exercise", Modifier.padding(start = 8.dp))
                }
            }
        }
    }
    if (renaming) {
        NameDialog("Rename routine", routine?.routine?.name.orEmpty(), { renaming = false }) {
            vm.write { dao.renameRoutine(id, it) }
        }
    }
    if (deleting) {
        ConfirmDialog(
            "Delete routine?", "Workouts already logged from it are kept.", "Delete",
            onDismiss = { deleting = false },
        ) { vm.write { dao.deleteRoutine(id) }; onBack() }
    }
}

@Composable
private fun RoutineExerciseCard(vm: GymViewModel, row: RoutineItem, unit: WeightUnit, undo: Undo) {
    val item = row.item
    TargetCard(
        row.exercise, item.id, item.sets, item.reps, item.weightKg, unit,
        onSets = { vm.write { dao.setRoutineSets(item.id, it) } },
        onReps = { vm.write { dao.setRoutineReps(item.id, it) } },
        onWeight = { vm.write { dao.setRoutineWeight(item.id, it) } },
        onRemove = {
            vm.write { dao.deleteRoutineExercise(item.id) }
            undo.offer("${row.exercise.name} removed") { vm.write { dao.insertRoutineExercise(item) } }
        },
    )
}

/** Editable sets, reps and weight for one exercise. [key] must change when the values are replaced from outside. */
@Composable
fun TargetCard(
    exercise: Exercise, key: Any, sets: Int, reps: Int, weightKg: Double, unit: WeightUnit,
    onSets: (Int) -> Unit, onReps: (Int) -> Unit, onWeight: (Double) -> Unit, onRemove: () -> Unit,
    onOpen: (() -> Unit)? = null, footer: @Composable () -> Unit = {},
) = Card(Modifier.fillMaxWidth()) {
    Column(Modifier.padding(start = 16.dp, end = 8.dp, top = 12.dp, bottom = 12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(
                Modifier.weight(1f).clickable(enabled = onOpen != null) { onOpen?.invoke() },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                ExerciseThumb(exercise.id, exercise.muscle, exercise.equipment)
                Column {
                    Text(exercise.name, style = MaterialTheme.typography.titleMedium)
                    Text(
                        exercise.muscle.titled(), style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            IconButton(onRemove) { Icon(Icons.Default.Close, "Remove ${exercise.name}") }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Sets", Modifier.weight(1f))
            FilledTonalIconButton({ onSets(sets - 1) }, enabled = sets > 1) { Text("−") }
            Text("$sets", Modifier.padding(horizontal = 12.dp), style = MaterialTheme.typography.titleMedium)
            FilledTonalIconButton({ onSets(sets + 1) }, enabled = sets < 20) { Text("+") }
        }
        Row(Modifier.padding(end = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WeightField(key, weightKg, unit, Modifier.weight(1f), isPair(exercise.id), onWeight)
            CountField(key, reps, exercise.measure, Modifier.weight(1f), onReps)
        }
        footer()
    }
}
