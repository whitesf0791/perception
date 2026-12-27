package app.gymlog.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.WeightUnit
import app.gymlog.data.isPair

/** Edits a copy of a finished workout. Nothing is stored until Save. */
@Composable
fun WorkoutEditScreen(vm: GymViewModel, onBack: () -> Unit, onAddExercise: () -> Unit) {
    val current by vm.draft.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()
    var leaving by rememberSaveable { mutableStateOf(false) }
    val draft = current
    // The copy lives in memory, so it is gone if Android closed the app in between.
    if (draft == null) {
        Scaffold(topBar = { GymTopBar("Edit workout", onBack) }) { EmptyMessage("Go back and open the workout again.", Modifier.padding(it)) }
        return
    }
    val leave = { if (draft.changed) leaving = true else onBack() }
    BackHandler(onBack = leave)

    Scaffold(
        topBar = {
            GymTopBar("Edit workout", leave) {
                Button(
                    { vm.saveDraft(); onBack() }, Modifier.padding(end = 8.dp),
                    enabled = draft.name.isNotBlank() && draft.exercises.any { e -> e.sets.any { it.reps > 0 } },
                ) { Text("Save") }
            }
        },
    ) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding).imePadding(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                var name by rememberSaveable(draft.workoutId) { mutableStateOf(draft.name) }
                OutlinedTextField(
                    name, { text -> name = text; vm.editDraft { it.copy(name = text) } },
                    Modifier.fillMaxWidth(), label = { Text("Name") }, singleLine = true,
                )
                Text(
                    "Sets with 0 reps are removed when you save.", Modifier.padding(top = 4.dp),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            items(draft.exercises, key = { it.key }) { DraftCard(vm, it, profile.unit) }
            item {
                OutlinedButton(onAddExercise, Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.Add, null)
                    Text("Add exercise", Modifier.padding(start = 8.dp))
                }
            }
        }
    }
    if (leaving) {
        ConfirmDialog(
            "Discard changes?", "The workout stays as it was.", "Discard", onDismiss = { leaving = false }, onConfirm = onBack,
        )
    }
}

@Composable
private fun DraftCard(vm: GymViewModel, exercise: DraftExercise, unit: WeightUnit) {
    fun edit(change: (DraftExercise) -> DraftExercise) = vm.editDraft { d ->
        d.copy(exercises = d.exercises.map { if (it.key == exercise.key) change(it) else it })
    }
    fun editSet(id: Long, change: (DraftSet) -> DraftSet) =
        edit { e -> e.copy(sets = e.sets.map { if (it.key == id) change(it) else it }) }

    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(start = 16.dp, end = 4.dp, top = 8.dp, bottom = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(exercise.name, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                IconButton({ vm.editDraft { d -> d.copy(exercises = d.exercises.filter { it.key != exercise.key }) } }) {
                    Icon(Icons.Default.Delete, "Remove ${exercise.name}")
                }
            }
            if (isPair(exercise.exerciseId)) PairNote()
            exercise.sets.forEachIndexed { i, set ->
                key(set.key) {
                    Row(
                        Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text("${i + 1}", Modifier.widthIn(min = 20.dp), style = MaterialTheme.typography.titleSmall)
                        WeightField(set.key, set.weightKg, unit, Modifier.weight(1f)) { kg ->
                            editSet(set.key) { it.copy(weightKg = kg) }
                        }
                        CountField(set.key, set.reps, exercise.measure, Modifier.weight(1f)) { reps ->
                            editSet(set.key) { it.copy(reps = reps) }
                        }
                        IconButton({ edit { e -> e.copy(sets = e.sets.filter { it.key != set.key }) } }) {
                            Icon(Icons.Default.Close, "Remove set ${i + 1}")
                        }
                    }
                }
            }
            TextButton({
                edit { e -> e.copy(sets = e.sets + (e.sets.lastOrNull() ?: DraftSet(0, 10, 0.0)).copy(key = newDraftKey())) }
            }) { Text("Add set") }
        }
    }
}
