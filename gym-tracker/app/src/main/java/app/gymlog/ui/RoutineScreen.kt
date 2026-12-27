package app.gymlog.ui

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
import app.gymlog.data.RoutineItem
import app.gymlog.data.WeightUnit

@Composable
fun RoutineScreen(vm: GymViewModel, id: Long, onBack: () -> Unit, onAddExercise: () -> Unit) {
    val routine by remember(id) { vm.dao.routine(id) }.collectAsStateWithLifecycle(null)
    val profile by vm.profile.collectAsStateWithLifecycle()
    var renaming by rememberSaveable { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf(false) }

    Scaffold(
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
            items(routine?.items.orEmpty(), key = { it.item.id }) { RoutineExerciseCard(vm, it, profile.unit) }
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
private fun RoutineExerciseCard(vm: GymViewModel, row: RoutineItem, unit: WeightUnit) {
    val item = row.item
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(row.exercise.name, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                IconButton({ vm.write { dao.deleteRoutineExercise(item.id) } }) {
                    Icon(Icons.Default.Close, "Remove ${row.exercise.name}")
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Sets", Modifier.weight(1f))
                FilledTonalIconButton(
                    { vm.write { dao.setRoutineSets(item.id, item.sets - 1) } }, enabled = item.sets > 1,
                ) { Text("−") }
                Text("${item.sets}", Modifier.padding(horizontal = 12.dp), style = MaterialTheme.typography.titleMedium)
                FilledTonalIconButton(
                    { vm.write { dao.setRoutineSets(item.id, item.sets + 1) } }, enabled = item.sets < 20,
                ) { Text("+") }
            }
            Row(Modifier.padding(end = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WeightField(item.id, item.weightKg, unit, Modifier.weight(1f)) {
                    vm.write { dao.setRoutineWeight(item.id, it) }
                }
                CountField(item.id, item.reps, row.exercise.measure, Modifier.weight(1f)) {
                    vm.write { dao.setRoutineReps(item.id, it) }
                }
            }
        }
    }
}
