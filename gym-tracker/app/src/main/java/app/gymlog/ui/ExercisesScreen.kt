package app.gymlog.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.Exercise
import app.gymlog.data.Measure
import app.gymlog.data.MuscleGroup
import app.gymlog.data.allMuscles
import app.gymlog.data.groupOf
import app.gymlog.data.illustrations

/** Matches every typed word in any order, so "press dumbbell" finds "Dumbbell Bench Press". */
fun filterExercises(
    all: List<Exercise>, query: String, group: MuscleGroup?, equipment: String?, favorites: Boolean,
    illustrated: Boolean = false,
): Map<String, List<Exercise>> {
    val words = query.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    val hits = all.filter { e ->
        (group == null || e.muscle in group.muscles) &&
            (equipment == null || e.equipment == equipment) &&
            (!favorites || e.favorite) &&
            (!illustrated || e.id in illustrations) &&
            words.all { e.name.contains(it, ignoreCase = true) }
    }.groupBy { it.muscle }
    // Exercises with a diagram are the common ones, so they lead each section.
    return allMuscles.filter { it in hits }
        .associateWith { muscle -> hits.getValue(muscle).sortedByDescending { it.id in illustrations } }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun ExercisesScreen(vm: GymViewModel, title: String, onBack: (() -> Unit)? = null, onSelect: (Exercise) -> Unit) {
    val all by vm.exercises.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf<MuscleGroup?>(null) }
    var equipment by rememberSaveable { mutableStateOf<String?>(null) }
    var favorites by rememberSaveable { mutableStateOf(false) }
    var illustrated by rememberSaveable { mutableStateOf(false) }
    var creating by rememberSaveable { mutableStateOf(false) }

    val equipments = remember(all) { all.orEmpty().map { it.equipment }.filter { it.isNotEmpty() }.distinct().sorted() }
    val sections = remember(all, query, group, equipment, favorites, illustrated) {
        filterExercises(all.orEmpty(), query, group, equipment, favorites, illustrated)
    }

    // With nothing chosen, start from a picture of the body instead of 897 names.
    val landing = query.isBlank() && group == null && equipment == null && !favorites && !illustrated
    BackHandler(enabled = !landing) {
        query = ""; group = null; equipment = null; favorites = false; illustrated = false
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
            // Wraps so every muscle group stays in view; the longer second row scrolls.
            if (!landing) FlowRow(
                Modifier.padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                MuscleGroup.entries.forEach {
                    FilterChip(group == it, { group = if (group == it) null else it }, { Text(it.label) })
                }
            }
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                item { FilterChip(illustrated, { illustrated = !illustrated }, { Text("With diagram") }) }
                item { FilterChip(favorites, { favorites = !favorites }, { Text("Favorites") }) }
                if (!landing) items(equipments) {
                    FilterChip(equipment == it, { equipment = if (equipment == it) null else it }, { Text(it.titled()) })
                }
            }
            when {
                all.isNullOrEmpty() -> EmptyMessage("Loading exercises…")
                landing -> GroupGrid(all.orEmpty()) { group = it }
                sections.isEmpty() -> EmptyMessage("No exercises match these filters.")
                else -> LazyColumn(Modifier.fillMaxSize()) {
                    sections.forEach { (muscle, exercises) ->
                        stickyHeader(key = "header-$muscle") {
                            Text(
                                "${muscle.titled()} (${exercises.size})",
                                Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface)
                                    .padding(horizontal = 16.dp, vertical = 8.dp),
                                style = MaterialTheme.typography.titleSmall,
                                color = groupOf(muscle).color,
                            )
                        }
                        items(exercises, key = { it.id }) { e ->
                            ListItem(
                                leadingContent = { ExerciseThumb(e.id, e.muscle, e.equipment) },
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
    if (creating) CreateExerciseDialog(equipments, { creating = false }) { name, muscle, gear, measure, pair ->
        vm.write { addCustomExercise(name, muscle, gear, measure, pair) }
        query = name
        group = null
        equipment = null
        favorites = false
    }
}

@Composable
private fun GroupGrid(all: List<Exercise>, onSelect: (MuscleGroup) -> Unit) = LazyVerticalGrid(
    GridCells.Fixed(2), Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
) {
    items(MuscleGroup.entries) { group ->
        val color = group.color
        Row(
            Modifier.clip(RoundedCornerShape(20.dp)).background(color.copy(alpha = 0.14f))
                .clickable { onSelect(group) }.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(group.label, style = MaterialTheme.typography.titleMedium, color = color)
                Text("${all.count { it.muscle in group.muscles }}", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            BodyMap(group.back, group.muscles, emptyList(), color, Modifier.height(116.dp))
        }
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
    equipments: List<String>, onDismiss: () -> Unit, onSave: (String, String, String, Measure, Boolean) -> Unit,
) {
    var name by rememberSaveable { mutableStateOf("") }
    var muscle by rememberSaveable { mutableStateOf(allMuscles.first()) }
    var equipment by rememberSaveable { mutableStateOf("other") }
    var measure by rememberSaveable { mutableStateOf(Measure.REPS) }
    var pair by rememberSaveable { mutableStateOf(true) }
    val canPair = equipment == "dumbbell" || equipment == "kettlebells"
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
                if (canPair) {
                    Row(
                        Modifier.fillMaxWidth().toggleable(pair, role = Role.Checkbox) { pair = it },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Checkbox(pair, null, Modifier.padding(12.dp))
                        Text("Uses two at once. I'll log the weight of one.")
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                enabled = name.isNotBlank(),
                onClick = { onDismiss(); onSave(name.trim(), muscle, equipment, measure, pair && canPair) },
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
private fun Step(number: Int, text: String, accent: Color) = Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Box(
        Modifier.size(28.dp).clip(CircleShape).background(accent.copy(alpha = 0.16f)),
        contentAlignment = Alignment.Center,
    ) { Text("$number", style = MaterialTheme.typography.labelLarge, color = accent) }
    Text(text, Modifier.weight(1f).padding(top = 2.dp))
}

@Composable
private fun Avoid(text: String) = Row(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
        .background(MaterialTheme.colorScheme.secondaryContainer).padding(16.dp),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
) {
    val color = MaterialTheme.colorScheme.onSecondaryContainer
    Icon(Icons.Default.Warning, null, tint = color)
    Column {
        Text("Common mistake", style = MaterialTheme.typography.labelLarge, color = color)
        Text(text, color = color)
    }
}

@Composable
fun ExerciseDetailScreen(vm: GymViewModel, id: String, onBack: () -> Unit) {
    val exercise by remember(id) { vm.dao.exercise(id) }.collectAsStateWithLifecycle(null)
    val logged by remember(id) { vm.dao.loggedSets(id) }.collectAsStateWithLifecycle(emptyList())
    val profile by vm.profile.collectAsStateWithLifecycle()
    var deleting by rememberSaveable { mutableStateOf(false) }
    var detailed by rememberSaveable { mutableStateOf(false) }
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
        val accent = groupOf(e.muscle).color
        val art = illustrations[e.id]
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text(e.name, style = MaterialTheme.typography.headlineSmall)
                Text(e.tagline(), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (art != null) {
                item { FigurePanel(art, e.name, accent) }
                itemsIndexed(art.movement.steps) { i, step -> Step(i + 1, step, accent) }
                item { Avoid(art.movement.avoid) }
            }
            item {
                val secondary = e.secondaryMuscles.split(", ").filter { it.isNotEmpty() }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Main muscle", style = MaterialTheme.typography.labelMedium)
                        Text(e.muscle.titled(), style = MaterialTheme.typography.titleMedium, color = accent)
                        if (secondary.isNotEmpty()) {
                            Text("Also works", Modifier.padding(top = 8.dp), style = MaterialTheme.typography.labelMedium)
                            Text(secondary.joinToString(", ").titled())
                        }
                    }
                    listOf(false, true).forEach { BodyMap(it, listOf(e.muscle), secondary, accent, Modifier.height(180.dp)) }
                }
            }
            if (e.instructions.isNotEmpty()) {
                if (art != null) {
                    item {
                        TextButton({ detailed = !detailed }) {
                            Text(if (detailed) "Hide full instructions" else "Read full instructions")
                        }
                    }
                } else {
                    item { Text("How to do it", style = MaterialTheme.typography.titleMedium) }
                }
                if (art == null || detailed) {
                    itemsIndexed(e.instructions.lines()) { i, step -> Step(i + 1, step, accent) }
                }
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
