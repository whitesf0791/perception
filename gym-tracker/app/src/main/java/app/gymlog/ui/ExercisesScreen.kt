package app.gymlog.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.Exercise
import app.gymlog.data.Measure
import app.gymlog.data.MuscleGroup
import app.gymlog.data.allMuscles

/** Matches every typed word in any order, so "press dumbbell" finds "Dumbbell Bench Press". */
fun filterExercises(
    all: List<Exercise>, query: String, group: MuscleGroup?, equipment: String?, favorites: Boolean,
): Map<String, List<Exercise>> {
    val words = query.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    val hits = all.filter { e ->
        (group == null || e.muscle in group.muscles) &&
            (equipment == null || e.equipment == equipment) &&
            (!favorites || e.favorite) &&
            words.all { e.name.contains(it, ignoreCase = true) }
    }.groupBy { it.muscle }
    return allMuscles.filter { it in hits }.associateWith { hits.getValue(it) }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun ExercisesScreen(vm: GymViewModel, title: String, onBack: (() -> Unit)? = null, onSelect: (Exercise) -> Unit) {
    val all by vm.exercises.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf<MuscleGroup?>(null) }
    var equipment by rememberSaveable { mutableStateOf<String?>(null) }
    var favorites by rememberSaveable { mutableStateOf(false) }
    var creating by rememberSaveable { mutableStateOf(false) }

    val equipments = remember(all) { all.orEmpty().map { it.equipment }.filter { it.isNotEmpty() }.distinct().sorted() }
    val sections = remember(all, query, group, equipment, favorites) {
        filterExercises(all.orEmpty(), query, group, equipment, favorites)
    }

    Scaffold(
        topBar = {
            GymTopBar(title, onBack) {
                IconButton({ creating = true }) { Icon(Icons.Default.Add, "Create exercise") }
            }
        },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).imePadding()) {
            OutlinedTextField(
                query, { query = it },
                Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                placeholder = { Text("Search") },
                leadingIcon = { Icon(Icons.Default.Search, null) },
                singleLine = true,
            )
            // Wraps so every muscle group stays in view; the longer equipment list scrolls.
            FlowRow(
                Modifier.padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                MuscleGroup.entries.forEach {
                    FilterChip(group == it, { group = if (group == it) null else it }, { Text(it.label) })
                }
                FilterChip(favorites, { favorites = !favorites }, { Text("Favorites") })
            }
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(equipments) {
                    FilterChip(equipment == it, { equipment = if (equipment == it) null else it }, { Text(it.titled()) })
                }
            }
            when {
                all.isNullOrEmpty() -> EmptyMessage("Loading exercises…")
                sections.isEmpty() -> EmptyMessage("No exercises match these filters.")
                else -> LazyColumn(Modifier.fillMaxSize()) {
                    sections.forEach { (muscle, exercises) ->
                        stickyHeader(key = "header-$muscle") {
                            Text(
                                "${muscle.titled()} (${exercises.size})",
                                Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface)
                                    .padding(horizontal = 16.dp, vertical = 8.dp),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                        items(exercises, key = { it.id }) { e ->
                            ListItem(
                                headlineContent = { Text(e.name) },
                                supportingContent = { Text(e.tagline()) },
                                trailingContent = { FavoriteButton(vm, e) },
                                modifier = Modifier.clickable { onSelect(e) },
                            )
                        }
                    }
                }
            }
        }
    }
    if (creating) CreateExerciseDialog(equipments, { creating = false }) { name, muscle, gear, measure ->
        vm.write { addCustomExercise(name, muscle, gear, measure) }
        query = name
        group = null
        equipment = null
        favorites = false
    }
}

private fun Exercise.tagline() =
    listOf(equipment, level, category).filter { it.isNotEmpty() }.joinToString(" · ") { it.titled() }

@Composable
private fun FavoriteButton(vm: GymViewModel, exercise: Exercise) {
    IconButton({ vm.write { dao.setFavorite(exercise.id, !exercise.favorite) } }) {
        Icon(
            if (exercise.favorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
            if (exercise.favorite) "Remove ${exercise.name} from favorites" else "Add ${exercise.name} to favorites",
            tint = if (exercise.favorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun CreateExerciseDialog(
    equipments: List<String>, onDismiss: () -> Unit, onSave: (String, String, String, Measure) -> Unit,
) {
    var name by rememberSaveable { mutableStateOf("") }
    var muscle by rememberSaveable { mutableStateOf(allMuscles.first()) }
    var equipment by rememberSaveable { mutableStateOf("other") }
    var measure by rememberSaveable { mutableStateOf(Measure.REPS) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create exercise") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    name, { name = it }, label = { Text("Name") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                )
                Dropdown("Muscle", allMuscles, muscle, { it.titled() }) { muscle = it }
                Dropdown("Equipment", equipments, equipment, { it.titled() }) { equipment = it }
                Dropdown("Count in", Measure.entries, measure, { it.label }) { measure = it }
            }
        },
        confirmButton = {
            TextButton(
                enabled = name.isNotBlank(),
                onClick = { onDismiss(); onSave(name.trim(), muscle, equipment, measure) },
            ) { Text("Save") }
        },
        dismissButton = { TextButton(onDismiss) { Text("Cancel") } },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun <T> Dropdown(label: String, options: List<T>, selected: T, text: (T) -> String, onSelect: (T) -> Unit) {
    var open by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(open, { open = it }) {
        OutlinedTextField(
            text(selected), {}, Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable),
            readOnly = true, singleLine = true, label = { Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(open) },
        )
        ExposedDropdownMenu(open, { open = false }) {
            options.forEach { DropdownMenuItem({ Text(text(it)) }, { onSelect(it); open = false }) }
        }
    }
}

@Composable
fun ExerciseDetailScreen(vm: GymViewModel, id: String, onBack: () -> Unit) {
    val exercise by remember(id) { vm.dao.exercise(id) }.collectAsStateWithLifecycle(null)
    val logged by remember(id) { vm.dao.loggedSets(id) }.collectAsStateWithLifecycle(emptyList())
    val profile by vm.profile.collectAsStateWithLifecycle()
    var deleting by rememberSaveable { mutableStateOf(false) }
    val e = exercise

    Scaffold(
        topBar = {
            GymTopBar(e?.name.orEmpty(), onBack) {
                if (e != null) {
                    FavoriteButton(vm, e)
                    if (e.custom) IconButton({ deleting = true }) { Icon(Icons.Default.Delete, "Delete exercise") }
                }
            }
        },
    ) { padding ->
        if (e == null) return@Scaffold
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text(e.name, style = MaterialTheme.typography.headlineSmall)
                Text(e.tagline(), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            item {
                Text("Targets: ${e.muscle.titled()}")
                if (e.secondaryMuscles.isNotEmpty()) Text("Also works: ${e.secondaryMuscles}")
            }
            if (e.instructions.isNotEmpty()) {
                item { Text("How to", style = MaterialTheme.typography.titleMedium) }
                items(e.instructions.lines().mapIndexed { i, step -> "${i + 1}. $step" }) { Text(it) }
            }
            item { Text("Your history", style = MaterialTheme.typography.titleMedium) }
            if (logged.isEmpty()) {
                item { Text("Not logged yet.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            } else {
                val best = logged.maxWith(compareBy({ it.weightKg }, { it.reps }))
                item { Text("Best set: ${formatSet(best, profile.unit)}", color = MaterialTheme.colorScheme.primary) }
                items(logged.groupBy { it.workoutId }.values.toList()) { sets ->
                    Text(formatDate(sets.first().startedAt), style = MaterialTheme.typography.labelLarge)
                    Text(sets.joinToString(", ") { formatSet(it, profile.unit) })
                }
            }
        }
    }
    if (deleting) {
        ConfirmDialog(
            "Delete exercise?", "It is also removed from your routines. Logged workouts are kept.", "Delete",
            onDismiss = { deleting = false },
        ) { vm.write { dao.deleteCustomExercise(id) }; onBack() }
    }
}
