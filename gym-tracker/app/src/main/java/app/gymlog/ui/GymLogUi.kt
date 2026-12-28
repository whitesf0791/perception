package app.gymlog.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavController
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.gymlog.data.programs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private enum class Tab(val route: String, val label: String, val icon: ImageVector) {
    WORKOUT("workout", "Workout", DumbbellIcon),
    EXERCISES("exercises", "Exercises", BodyIcon),
    HISTORY("history", "History", Icons.Default.DateRange),
    HEALTH("health", "Health", Icons.Default.Favorite),
    PROFILE("profile", "Profile", Icons.Default.Person),
}

@Composable
fun GymLogUi(vm: GymViewModel = viewModel()) = GymTheme {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    val back: () -> Unit = { nav.popBackStack() }

    val context = LocalContext.current.applicationContext
    val profile by vm.profile.collectAsStateWithLifecycle()
    val bodyArt by produceState<BodyArt?>(null, profile.sex) {
        value = withContext(Dispatchers.Default) { loadBodyArt(context, profile.sex) }
    }

    val setupDone by vm.setupDone.collectAsStateWithLifecycle()
    if (!setupDone) {
        SetupScreen(vm)
        return@GymTheme
    }
    CompositionLocalProvider(LocalBodyArt provides bodyArt) { Scaffold(
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            if (Tab.entries.any { it.route == route }) {
                NavigationBar {
                    Tab.entries.forEach { tab ->
                        NavigationBarItem(
                            selected = tab.route == route,
                            onClick = { nav.openTab(tab.route) },
                            icon = { Icon(tab.icon, null) },
                            label = {
                                // Five labels don't fit a small phone at large text sizes, so these stop growing at 115%.
                                val size = MaterialTheme.typography.labelMedium.fontSize
                                Text(
                                    tab.label, maxLines = 1, softWrap = false,
                                    fontSize = size * minOf(1f, 1.15f / LocalDensity.current.fontScale),
                                )
                            },
                        )
                    }
                }
            }
        },
    ) { padding ->
        NavHost(
            nav, startDestination = Tab.WORKOUT.route,
            modifier = Modifier.padding(padding).consumeWindowInsets(padding),
        ) {
            val longId = listOf(navArgument("id") { type = NavType.LongType })

            composable(Tab.WORKOUT.route) {
                WorkoutScreen(
                    vm,
                    onAddExercise = { nav.navigate("pick/workout/$it") },
                    onEditRoutine = { nav.navigate("routine/$it") },
                    onOpenExercise = { nav.navigate("exercise/$it") },
                    onOpenProgram = { nav.navigate("program/$it") },
                    onBuild = { nav.navigate("build") },
                    onOpenPlan = { nav.navigate("plan") },
                )
            }
            composable(Tab.EXERCISES.route) {
                ExercisesScreen(vm, title = "Exercises", onSelect = { nav.navigate("exercise/${it.id}") })
            }
            composable(Tab.HISTORY.route) { HistoryScreen(vm, onOpen = { nav.navigate("log/$it") }, onOpenProgress = { nav.navigate("progress/$it") }) }
            composable(Tab.HEALTH.route) { HealthScreen(vm, onProfile = { nav.openTab(Tab.PROFILE.route) }) }
            composable(Tab.PROFILE.route) { ProfileScreen(vm) }

            composable("pick/workout/{id}", longId) { stack ->
                val id = stack.arguments!!.getLong("id")
                ExercisesScreen(vm, title = "Add to workout", onBack = back, onSelect = {
                    vm.write { addToWorkout(id, it.id) }
                    back()
                })
            }
            composable("pick/routine/{id}", longId) { stack ->
                val id = stack.arguments!!.getLong("id")
                ExercisesScreen(vm, title = "Add to routine", onBack = back, onSelect = {
                    vm.write { addToRoutine(id, it.id) }
                    back()
                })
            }
            composable("exercise/{id}") {
                ExerciseDetailScreen(vm, it.arguments!!.getString("id")!!, back)
            }
            composable("progress/{id}") { ExerciseProgressScreen(vm, it.arguments!!.getString("id")!!, back) }
            composable("routine/{id}", longId) { stack ->
                val id = stack.arguments!!.getLong("id")
                RoutineScreen(vm, id, back, onAddExercise = { nav.navigate("pick/routine/$id") })
            }
            composable("log/{id}", longId) {
                WorkoutLogScreen(
                    vm, it.arguments!!.getLong("id"), back, onEdit = { nav.navigate("edit") },
                    onOpenProgress = { nav.navigate("progress/$it") },
                    onGoToWorkout = { back(); nav.openTab(Tab.WORKOUT.route) },
                )
            }
            composable("program/{id}") { stack ->
                val program = programs.first { it.id == stack.arguments!!.getString("id") }
                ProgramScreen(vm, program, back, onOpenExercise = { nav.navigate("exercise/$it") })
            }
            composable("build") { BuilderScreen(vm, back, onBuilt = { nav.navigate("plan") }) }
            composable("plan") {
                PlanScreen(
                    vm, back, onOpenExercise = { nav.navigate("exercise/$it") },
                    onStarted = { nav.popBackStack(Tab.WORKOUT.route, inclusive = false) },
                )
            }
            composable("edit") { WorkoutEditScreen(vm, back, onAddExercise = { nav.navigate("pick/edit") }) }
            composable("pick/edit") {
                ExercisesScreen(vm, title = "Add to workout", onBack = back, onSelect = { e ->
                    vm.editDraft { it.copy(exercises = it.exercises + e.toDraft()) }
                    back()
                })
            }
        }
    } }
}

private fun NavController.openTab(route: String) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}
