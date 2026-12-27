package app.gymlog.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.gymlog.data.LoggedSet
import app.gymlog.data.Measure
import app.gymlog.data.WeightUnit
import app.gymlog.data.parseWeight
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GymTopBar(title: String, onBack: (() -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}) {
    TopAppBar(
        title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        navigationIcon = {
            if (onBack != null) {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
            }
        },
        actions = actions,
    )
}

@Composable
fun EmptyMessage(text: String, modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
        Text(text, textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
fun ConfirmDialog(title: String, text: String, confirm: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = { TextButton(onClick = { onDismiss(); onConfirm() }) { Text(confirm) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun NameDialog(title: String, initial: String = "", onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var name by rememberSaveable { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            OutlinedTextField(
                name, { name = it }, label = { Text("Name") }, singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
            )
        },
        confirmButton = {
            TextButton(enabled = name.isNotBlank(), onClick = { onDismiss(); onSave(name.trim()) }) {
                Text("Save")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

/**
 * Number fields own their text while on screen and push valid values out. Feeding the stored
 * value back in on every keystroke would eat input such as a trailing decimal point.
 */
@Composable
fun WeightField(
    key: Any, weightKg: Double, unit: WeightUnit, modifier: Modifier, pair: Boolean = false, onChange: (Double) -> Unit,
) {
    var text by rememberSaveable(key, unit) {
        mutableStateOf(if (weightKg == 0.0) "" else unit.format(weightKg))
    }
    val valid = parseWeight(text) != null
    OutlinedTextField(
        value = text,
        onValueChange = { text = it; parseWeight(it)?.let { value -> onChange(unit.toKg(value)) } },
        modifier = modifier, singleLine = true, isError = !valid,
        label = { Text(if (pair) "${unit.label} each" else unit.label, maxLines = 1) }, placeholder = { Text("0") },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
    )
}

@Composable
fun CountField(key: Any, count: Int, measure: Measure, modifier: Modifier, onChange: (Int) -> Unit) {
    var text by rememberSaveable(key) { mutableStateOf(if (count == 0) "" else "$count") }
    OutlinedTextField(
        value = text,
        onValueChange = { input ->
            text = input.filter(Char::isDigit).take(4)
            onChange(text.toIntOrNull() ?: 0)
        },
        modifier = modifier, singleLine = true,
        label = { Text(measure.label) }, placeholder = { Text("0") },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
    )
}

@Composable
fun PairNote() = Text(
    "Enter the weight of one. Totals count both.",
    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
)

/** Shows "removed" messages with an Undo button. Pass [host] to the screen's Scaffold. */
class Undo(val host: SnackbarHostState, private val scope: CoroutineScope) {
    fun offer(message: String, onUndo: () -> Unit) {
        host.currentSnackbarData?.dismiss()
        scope.launch {
            val result = host.showSnackbar(message, "Undo", duration = SnackbarDuration.Long)
            if (result == SnackbarResult.ActionPerformed) onUndo()
        }
    }
}

@Composable
fun rememberUndo(): Undo {
    val scope = rememberCoroutineScope()
    return remember { Undo(SnackbarHostState(), scope) }
}

fun String.titled() = replaceFirstChar(Char::uppercase)

fun formatSet(reps: Int, weightKg: Double, measure: Measure, unit: WeightUnit): String {
    val count = when (measure) {
        Measure.REPS -> "$reps"
        Measure.SECONDS -> "$reps s"
        Measure.MINUTES -> "$reps min"
    }
    return when {
        weightKg > 0 -> "${unit.format(weightKg)} ${unit.label} × $count"
        measure == Measure.REPS -> "$count reps"
        else -> count
    }
}

fun formatSet(set: LoggedSet, unit: WeightUnit) = formatSet(set.reps, set.weightKg, set.measure, unit)

private val dateFormat = DateTimeFormatter.ofPattern("EEE, MMM d, yyyy")

fun formatDate(millis: Long): String = dateFormat.format(Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()))

private val shortDateFormat = DateTimeFormatter.ofPattern("MMM d, yyyy")

fun formatShortDate(millis: Long): String =
    shortDateFormat.format(Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()))

fun formatTime(millis: Long): String = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
    .format(Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()))

fun formatDuration(millis: Long): String {
    val minutes = millis / 60_000
    return if (minutes < 60) "$minutes min" else "${minutes / 60} h ${minutes % 60} min"
}
