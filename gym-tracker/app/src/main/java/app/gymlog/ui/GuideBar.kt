package app.gymlog.ui

import android.content.Context
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.SetEntry
import app.gymlog.data.WeightUnit
import app.gymlog.data.WorkoutFull
import app.gymlog.data.WorkoutItem
import app.gymlog.data.restSeconds
import kotlinx.coroutines.delay

class NextSet(val item: WorkoutItem, val set: SetEntry, val number: Int)

/** The first set not yet done, in workout order. */
fun nextSet(workout: WorkoutFull): NextSet? = workout.items.firstNotNullOfOrNull { item ->
    val index = item.sets.indexOfFirst { !it.done }
    if (index < 0) null else NextSet(item, item.sets[index], index + 1)
}

/** Walks through the workout: what to do now, a button to log it, and the rest countdown. */
@Composable
fun GuideBar(vm: GymViewModel, next: NextSet?, unit: WeightUnit) {
    val until by vm.restUntil.collectAsStateWithLifecycle()
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val context = LocalContext.current
    LaunchedEffect(until) {
        val end = until ?: return@LaunchedEffect
        now = System.currentTimeMillis()
        val live = end > now
        while (now < end) {
            delay(200)
            now = System.currentTimeMillis()
        }
        // Stay quiet when the rest ran out while the app was in the background.
        if (live) buzz(context)
        vm.endRest()
    }
    val left = until?.let { ((it - now + 999) / 1000).toInt().coerceAtLeast(0) } ?: 0

    Surface(color = MaterialTheme.colorScheme.primaryContainer) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            if (left > 0 && next != null) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "Rest ${left / 60}:${"%02d".format(left % 60)}",
                        Modifier.weight(1f), style = MaterialTheme.typography.headlineSmall,
                    )
                    TextButton({ vm.extendRest(30) }) { Text("+30 s") }
                    TextButton({ vm.endRest() }) { Text("Skip rest") }
                }
            }
            if (next == null) {
                Text("All sets done. Tap Finish to save.", Modifier.padding(vertical = 8.dp), style = MaterialTheme.typography.titleMedium)
            } else {
                val exercise = next.item.exercise
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            "${if (left > 0) "Next" else "Now"}: ${exercise.name}",
                            style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                        Text("Set ${next.number} of ${next.item.sets.size}  ·  ${formatSet(next.set.reps, next.set.weightKg, exercise.measure, unit)}")
                    }
                    Button(
                        {
                            vm.write { dao.setDone(next.set.id, true) }
                            vm.rest(restSeconds(next.set.reps, exercise.measure))
                        },
                        enabled = next.set.reps > 0,
                    ) { Text("Set done") }
                }
            }
        }
    }
}

private fun buzz(context: Context) {
    context.getSystemService(Vibrator::class.java)
        ?.vibrate(VibrationEffect.createOneShot(400, VibrationEffect.DEFAULT_AMPLITUDE))
}
