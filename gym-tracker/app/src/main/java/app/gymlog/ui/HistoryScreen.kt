package app.gymlog.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.Button
import androidx.compose.material3.Card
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.WeightUnit
import app.gymlog.data.WorkoutFull

@Composable
fun HistoryScreen(vm: GymViewModel, onOpen: (Long) -> Unit) {
    val history by vm.history.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()
    Scaffold(topBar = { GymTopBar("History") }) { padding ->
        if (history?.isEmpty() == true) {
            EmptyMessage("Finished workouts appear here.", Modifier.padding(padding))
        }
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(history.orEmpty(), key = { it.workout.id }) { w ->
                Card({ onOpen(w.workout.id) }, Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text(w.workout.name, style = MaterialTheme.typography.titleMedium)
                        Text(formatDate(w.workout.startedAt), color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(w.summary(profile.unit), Modifier.padding(top = 8.dp))
                        Text(
                            w.items.map { it.exercise.muscle.titled() }.distinct().joinToString(", "),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

private fun WorkoutFull.summary(unit: WeightUnit) = listOfNotNull(
    workout.finishedAt?.let { formatDuration(it - workout.startedAt) },
    if (doneSets == 1) "1 set" else "$doneSets sets",
    volumeKg.takeIf { it > 0 }?.let { "${unit.format(it)} ${unit.label} total" },
).joinToString(" · ")

@Composable
fun WorkoutLogScreen(vm: GymViewModel, id: Long, onBack: () -> Unit, onEdit: () -> Unit, onGoToWorkout: () -> Unit) {
    val log by remember(id) { vm.dao.workout(id) }.collectAsStateWithLifecycle(null)
    val active by vm.active.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()
    var deleting by rememberSaveable { mutableStateOf(false) }
    var saved by rememberSaveable { mutableStateOf(false) }

    Scaffold(
        topBar = {
            GymTopBar(log?.workout?.name.orEmpty(), onBack) {
                log?.let { IconButton({ vm.startDraft(it); onEdit() }) { Icon(Icons.Default.Edit, "Edit workout") } }
                IconButton({ deleting = true }) { Icon(Icons.Default.Delete, "Delete workout") }
            }
        },
    ) { padding ->
        val w = log ?: return@Scaffold
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text("${formatDate(w.workout.startedAt)}, ${formatTime(w.workout.startedAt)}")
                Text(w.summary(profile.unit), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            items(w.items, key = { it.exercise.id }) { item ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text(item.exercise.name, style = MaterialTheme.typography.titleMedium)
                        Text(
                            item.exercise.muscle.titled(), Modifier.padding(bottom = 8.dp),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        item.sets.forEachIndexed { i, set ->
                            Text("${i + 1}.  ${formatSet(set.reps, set.weightKg, item.exercise.measure, profile.unit)}")
                        }
                    }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { vm.write { repeatWorkout(id) }; onGoToWorkout() },
                        enabled = active != null && active?.value == null,
                    ) { Text("Repeat") }
                    OutlinedButton({ vm.write { saveAsRoutine(id) }; saved = true }, enabled = !saved) {
                        Text(if (saved) "Saved" else "Save as routine")
                    }
                }
            }
        }
    }
    if (deleting) {
        ConfirmDialog(
            "Delete workout?", "This removes it from your history permanently.", "Delete",
            onDismiss = { deleting = false },
        ) { vm.write { dao.deleteWorkout(id) }; onBack() }
    }
}
