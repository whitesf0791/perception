package app.gymlog.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.gymlog.data.Measure
import app.gymlog.data.WeightUnit
import kotlin.math.roundToLong

/** The usual jump between weights. Kilogram dumbbells come in steps of 2, plates make 2.5. */
fun weightStep(equipment: String?, unit: WeightUnit) = when {
    unit == WeightUnit.LB -> 5.0
    equipment == "dumbbell" || equipment == "kettlebells" -> 2.0
    else -> 2.5
}

fun countStep(measure: Measure) = if (measure == Measure.SECONDS) 5 else 1

/** Adds [step] in the displayed unit, so repeated conversion to kilograms can't drift. */
fun addWeight(weightKg: Double, step: Double, unit: WeightUnit): Double {
    val shown = (weightKg / unit.toKg(1.0) * 100).roundToLong() / 100.0
    return unit.toKg((shown + step).coerceIn(0.0, 9999.0))
}

fun addCount(count: Int, step: Int) = (count + step).coerceIn(1, 9999)

/** [description] says what changes, because a screen reader would otherwise only read "plus". */
@Composable
fun StepButton(symbol: String, description: String, enabled: Boolean = true, onClick: () -> Unit) =
    FilledTonalIconButton(onClick, Modifier.semantics { contentDescription = description }, enabled = enabled) {
        Text(symbol, Modifier.clearAndSetSemantics {})
    }

/** The buttons under a list of exercises. */
@Composable
fun AddOrReorder(onAdd: (() -> Unit)?, names: List<Pair<Long, String>>, onReorder: (List<Long>) -> Unit) = Column {
    var open by remember { mutableStateOf(false) }
    if (onAdd != null) {
        OutlinedButton(onAdd, Modifier.fillMaxWidth()) {
            Icon(Icons.Default.Add, null)
            Text("Add exercise", Modifier.padding(start = 8.dp))
        }
    }
    if (names.size > 1) TextButton({ open = true }, Modifier.fillMaxWidth()) { Text("Change order") }
    if (open) ReorderDialog(names, { open = false }, onReorder)
}

/** Arrows rather than dragging: the cards are too tall to drag, and arrows work with a screen reader. */
@Composable
private fun ReorderDialog(names: List<Pair<Long, String>>, onDismiss: () -> Unit, onSave: (List<Long>) -> Unit) {
    var order by remember { mutableStateOf(names) }
    fun swap(a: Int, b: Int) { order = order.toMutableList().also { it[a] = order[b]; it[b] = order[a] } }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Change order") },
        text = {
            LazyColumn(Modifier.heightIn(max = 420.dp)) {
                itemsIndexed(order, key = { _, item -> item.first }) { i, (_, name) ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(name, Modifier.weight(1f))
                        IconButton({ swap(i, i - 1) }, enabled = i > 0) { Icon(Icons.Default.KeyboardArrowUp, "Move $name up") }
                        IconButton({ swap(i, i + 1) }, enabled = i < order.lastIndex) {
                            Icon(Icons.Default.KeyboardArrowDown, "Move $name down")
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton({ onDismiss(); onSave(order.map { it.first }) }) { Text("Save") } },
        dismissButton = { TextButton(onDismiss) { Text("Cancel") } },
    )
}
