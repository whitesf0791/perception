package app.gymlog.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle

/** Shown once, before anything else, on a phone where the app has never been used. */
@Composable
fun SetupScreen(vm: GymViewModel) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    Scaffold(topBar = { GymTopBar("Welcome to Gym Log") }) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding()
                .verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text("Your answers set suggested weights and health guidance. All of them are optional and can be changed later in Profile.")
            Section("About you") {
                UnitChoice(profile, vm::saveProfile)
                NameAndYear(profile, vm::saveProfile)
                BodyFields(profile, vm::saveProfile)
            }
            Button(vm::finishSetup, Modifier.fillMaxWidth()) { Text("Get started") }
            Section("Already have a backup?") { ImportControls(vm) }
        }
    }
}
