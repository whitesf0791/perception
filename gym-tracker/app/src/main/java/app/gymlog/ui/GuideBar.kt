package app.gymlog.ui

import android.Manifest
import android.content.Context
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.edit
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.RestTimer
import app.gymlog.data.SetEntry
import app.gymlog.data.WeightUnit
import app.gymlog.data.WorkoutFull
import app.gymlog.data.WorkoutItem
import kotlinx.coroutines.delay

class NextSet(val item: WorkoutItem, val set: SetEntry, val number: Int) {
    fun progress(unit: WeightUnit) =
        "Set $number of ${item.sets.size}  ·  ${formatSet(set.reps, set.weightKg, item.exercise.measure, unit)}"

    fun describe(unit: WeightUnit) = "${item.exercise.name}, ${progress(unit)}"
}

/** The first set not yet done, in workout order. [after] is a set about to be ticked off. */
fun nextSet(workout: WorkoutFull, after: SetEntry? = null): NextSet? = workout.items.firstNotNullOfOrNull { item ->
    val index = item.sets.indexOfFirst { !it.done && it.id != after?.id }
    if (index < 0) null else NextSet(item, item.sets[index], index + 1)
}

/** Asks once for permission to show the rest timer outside the app. The app works without it. */
@Composable
fun AskToNotify() {
    if (Build.VERSION.SDK_INT < 33) return
    val context = LocalContext.current
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    LaunchedEffect(Unit) {
        val prefs = context.getSharedPreferences("asked", Context.MODE_PRIVATE)
        if (!RestTimer.canNotify(context) && !prefs.getBoolean("notifications", false)) {
            prefs.edit { putBoolean("notifications", true) }
            ask.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
}

/** Walks through the workout: what to do now, a button to log it, and the rest countdown. */
@Composable
fun GuideBar(vm: GymViewModel, workout: WorkoutFull, next: NextSet?, unit: WeightUnit) {
    val until by vm.rest.until.collectAsStateWithLifecycle()
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(until) {
        // Only the display: the timer's own alarm announces the end.
        val end = until ?: return@LaunchedEffect
        now = System.currentTimeMillis()
        while (now < end) {
            delay(200)
            now = System.currentTimeMillis()
        }
    }
    val left = until?.let { ((it - now + 999) / 1000).toInt().coerceAtLeast(0) } ?: 0

    Surface(color = MaterialTheme.colorScheme.primaryContainer) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            if (left > 0 && next != null) {
                FlowRow(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(
                        "Rest ${left / 60}:${"%02d".format(left % 60)}",
                        Modifier.align(Alignment.CenterVertically), style = MaterialTheme.typography.headlineSmall,
                    )
                    Row {
                        TextButton({ vm.rest.extend(30) }) { Text("+30 s") }
                        TextButton({ vm.rest.cancel() }) { Text("Skip rest") }
                    }
                }
            }
            if (next == null) {
                Text("All sets done. Tap Finish to save.", Modifier.padding(vertical = 8.dp), style = MaterialTheme.typography.titleMedium)
            } else {
                // Full width, so long names wrap instead of being cut off.
                Text("${if (left > 0) "Next" else "Now"}: ${next.item.exercise.name}", style = MaterialTheme.typography.titleSmall)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    SetSteppers(vm, next, unit, Modifier.weight(1f))
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Set ${next.number} of ${next.item.sets.size}")
                        Button({ vm.completeSet(workout, next.set) }, enabled = next.set.reps > 0) { Text("Set done") }
                    }
                }
            }
        }
    }
}

/** Adjusts the current set without typing. */
@Composable
private fun SetSteppers(vm: GymViewModel, next: NextSet, unit: WeightUnit, modifier: Modifier) {
    val exercises by vm.exercises.collectAsStateWithLifecycle()
    val focus = LocalFocusManager.current
    val set = next.set
    val measure = next.item.exercise.measure
    val name = "set ${next.number} of ${next.item.exercise.name}"
    val step = weightStep(exercises?.find { it.id == next.item.exercise.exerciseId }?.equipment, unit)
    // Leaving the text field first lets it show the new value.
    fun weight(by: Double) { focus.clearFocus(); vm.write { changeSet(set.id, weight = { addWeight(it, by, unit) }) } }
    fun count(by: Int) { focus.clearFocus(); vm.write { changeSet(set.id, reps = { addCount(it, by) }) } }

    Column(modifier) {
        Stepper(
            if (set.weightKg > 0) "${unit.format(set.weightKg)} ${unit.label}" else "No weight",
            "weight for $name", set.weightKg > 0, { weight(-step) }, { weight(step) },
        )
        Stepper(
            formatSet(set.reps, 0.0, measure, unit), "${measure.label.lowercase()} for $name", set.reps > 1,
            { count(-countStep(measure)) }, { count(countStep(measure)) },
        )
    }
}

@Composable
private fun Stepper(value: String, what: String, canLower: Boolean, onLower: () -> Unit, onRaise: () -> Unit) =
    Row(verticalAlignment = Alignment.CenterVertically) {
        StepButton("−", "Lower $what", canLower, onLower)
        Text(value, Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium)
        StepButton("+", "Raise $what", onClick = onRaise)
    }
