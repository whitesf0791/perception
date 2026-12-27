package app.gymlog.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.WeightUnit
import java.time.LocalDate

@Composable
fun SettingsScreen(vm: GymViewModel, onBack: () -> Unit) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    var name by rememberSaveable { mutableStateOf(profile.name) }
    var year by rememberSaveable { mutableStateOf(profile.birthYear?.toString().orEmpty()) }
    val thisYear = LocalDate.now().year
    val validYear = year.toIntOrNull()?.takeIf { it in thisYear - 110..thisYear - 13 }

    Scaffold(topBar = { GymTopBar("Settings", onBack) }) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            OutlinedTextField(
                name, { name = it; vm.saveProfile(profile.copy(name = it.trim())) },
                Modifier.fillMaxWidth(), label = { Text("Name") }, singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
            )
            OutlinedTextField(
                year,
                { input ->
                    year = input.filter(Char::isDigit).take(4)
                    val parsed = year.toIntOrNull()
                    if (year.isEmpty()) vm.saveProfile(profile.copy(birthYear = null))
                    else if (parsed != null && parsed in thisYear - 110..thisYear - 13) {
                        vm.saveProfile(profile.copy(birthYear = parsed))
                    }
                },
                Modifier.fillMaxWidth(), label = { Text("Birth year") }, singleLine = true,
                isError = year.length == 4 && validYear == null,
                supportingText = { Text("Used for health guidance and suggested weights.") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WeightUnit.entries.forEach {
                    FilterChip(profile.unit == it, { vm.saveProfile(profile.copy(unit = it)) }, { Text(it.label) })
                }
            }
            BodyFields(profile, vm::saveProfile)
            Text(
                "Your profile and workouts are stored on this phone. The Health tab sends only your age " +
                    "and sex (male) to health.gov.\n\nExercise data: Free Exercise DB (public domain). Muscle map: react-native-body-highlighter, © 2022 ELABBASSI Hicham (MIT).",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
