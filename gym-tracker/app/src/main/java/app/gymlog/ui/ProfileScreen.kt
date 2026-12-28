package app.gymlog.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.Profile
import app.gymlog.data.WeightUnit
import java.time.LocalDate

/** The Profile tab: who you are, how the app behaves, and your data. */
@Composable
fun ProfileScreen(vm: GymViewModel) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    Scaffold(topBar = { GymTopBar("Profile") }) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding()
                .verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Section("About you") {
                NameAndYear(profile, vm::saveProfile)
                BodyFields(profile, vm::saveProfile)
            }
            Section("App settings") {
                UnitChoice(profile, vm::saveProfile)
            }
            Section("Backup") { BackupControls(vm) }
            Section("Privacy and credits") {
                Text(
                    "Your profile and workouts are stored on this phone. The Health tab sends only your age " +
                        "and sex to health.gov.\n\nExercise data: Free Exercise DB (public domain). Muscle map: " +
                        "react-native-body-highlighter, © 2022 ELABBASSI Hicham (MIT).",
                    style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
fun Section(title: String, content: @Composable () -> Unit) = Card(Modifier.fillMaxWidth()) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(
            title, Modifier.heading(),
            style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.primary,
        )
        content()
    }
}

@Composable
fun NameAndYear(profile: Profile, onSave: (Profile) -> Unit) {
    var name by rememberSaveable { mutableStateOf(profile.name) }
    var year by rememberSaveable { mutableStateOf(profile.birthYear?.toString().orEmpty()) }
    val thisYear = LocalDate.now().year
    fun parsedYear() = year.toIntOrNull()?.takeIf { it in thisYear - 110..thisYear - 13 }

    // The tab remembers its text, so pick up changes made elsewhere, such as an import.
    LaunchedEffect(profile.name) { if (name.trim() != profile.name) name = profile.name }
    LaunchedEffect(profile.birthYear) {
        if (parsedYear() != profile.birthYear) year = profile.birthYear?.toString().orEmpty()
    }
    OutlinedTextField(
        name, { name = it; onSave(profile.copy(name = it.trim())) },
        Modifier.fillMaxWidth(), label = { Text("Name") }, singleLine = true,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
    )
    OutlinedTextField(
        year,
        { input ->
            year = input.filter(Char::isDigit).take(4)
            if (year.isEmpty() || parsedYear() != null) onSave(profile.copy(birthYear = parsedYear()))
        },
        Modifier.fillMaxWidth(), label = { Text("Birth year") }, singleLine = true,
        isError = year.length == 4 && parsedYear() == null,
        supportingText = { Text("Used for health guidance and suggested weights.") },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
    )
}

@Composable
fun UnitChoice(profile: Profile, onSave: (Profile) -> Unit) =
    Choice("Units", WeightUnit.entries, { if (it == WeightUnit.KG) "Metric (kg, cm)" else "US (lb, ft)" }, { it == profile.unit }) {
        onSave(profile.copy(unit = it))
    }

@Composable
private fun BackupControls(vm: GymViewModel) {
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) {
        if (it != null) vm.exportTo(it)
    }
    Text(
        "Export saves your workouts, routines, exercises and profile to a file you choose. The file isn't encrypted.",
        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Button({ export.launch("gymlog-backup-${LocalDate.now()}.json") }) { Text("Export") }
    ImportControls(vm)
}

/** Also shows the result of an export, so there is one message at a time. */
@Composable
fun ImportControls(vm: GymViewModel) {
    val message by vm.backupMessage.collectAsStateWithLifecycle()
    val import = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) {
        if (it != null) vm.importFrom(it)
    }
    DisposableEffect(Unit) { onDispose { vm.clearBackupMessage() } }
    Text(
        "Import adds what's missing from a backup and never overwrites what's on this phone.",
        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    // Some file apps don't recognize .json, so accept the types they report instead.
    OutlinedButton({ import.launch(arrayOf("application/json", "application/octet-stream", "text/plain")) }) { Text("Import") }
    message?.let { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) }
}
