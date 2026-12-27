package app.gymlog.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.Exercise
import app.gymlog.data.Measure
import app.gymlog.data.Program

@Composable
fun ProgramCard(program: Program, exercises: List<Exercise>, modifier: Modifier = Modifier) {
    val muscles = program.items.mapNotNull { item -> exercises.find { it.id == item.exerciseId }?.muscle }
    Row(
        modifier.clip(RoundedCornerShape(24.dp))
            .background(Brush.linearGradient(listOf(Color(program.colors.first), Color(program.colors.second))))
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(program.name, style = MaterialTheme.typography.titleLarge, color = Color.White)
            Text(
                "${program.level}\n${program.items.size} exercises\nAbout ${program.minutes} min",
                Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodyMedium, color = Color.White,
            )
        }
        listOf(false, true).forEach { back ->
            BodyMap(back, muscles, emptyList(), Color.White, Modifier.height(112.dp), base = Color.White.copy(alpha = 0.25f))
        }
    }
}

@Composable
fun ProgramScreen(
    vm: GymViewModel, program: Program, onBack: () -> Unit, onOpenExercise: (String) -> Unit,
) {
    val exercises by vm.exercises.collectAsStateWithLifecycle()
    val active by vm.active.collectAsStateWithLifecycle()
    var saved by rememberSaveable { mutableStateOf(false) }
    val loaded = !exercises.isNullOrEmpty()
    val busy = active?.value != null

    Scaffold(topBar = { GymTopBar(program.name, onBack) }) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item { ProgramCard(program, exercises.orEmpty(), Modifier.fillMaxWidth()) }
            item { Text(program.about) }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        { vm.write { startTargets(program.name, targets(program)) }; onBack() },
                        enabled = loaded && active != null && !busy,
                    ) { Text("Start now") }
                    OutlinedButton({ vm.write { saveTargets(program.name, targets(program)) }; saved = true }, enabled = loaded && !saved) {
                        Text(if (saved) "Saved" else "Save and customize")
                    }
                }
                if (busy) Text("Finish your current workout first.", style = MaterialTheme.typography.bodySmall)
                if (saved) Text("Now in My routines, where you can edit it.", style = MaterialTheme.typography.bodySmall)
            }
            items(program.items) { item ->
                val e = exercises?.find { it.id == item.exerciseId } ?: return@items
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).clickable { onOpenExercise(e.id) },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    ExerciseThumb(e.id, e.muscle, e.equipment, 72.dp)
                    Column {
                        Text(e.name, style = MaterialTheme.typography.titleMedium)
                        Text(
                            "${item.sets} × ${item.count}${if (e.measure == Measure.SECONDS) " s" else ""}  ·  ${e.muscle.titled()}",
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
            item {
                Text(
                    "New to this? Tap an exercise to see how it's done. Pick a weight where the last two reps are " +
                        "hard but your form holds, and rest one to two minutes between sets.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}
