package app.gymlog.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.Experience
import app.gymlog.data.Gear
import app.gymlog.data.Goal
import app.gymlog.data.LoadKind
import app.gymlog.data.Measure
import app.gymlog.data.MuscleGroup
import app.gymlog.data.PlanItem
import app.gymlog.data.PlanRequest
import app.gymlog.data.Profile
import app.gymlog.data.Sex
import app.gymlog.data.Target
import app.gymlog.data.WeightUnit
import app.gymlog.data.restSeconds
import app.gymlog.data.trainableGroups
import java.time.LocalDate
import java.util.Locale
import kotlin.math.roundToInt

private const val CM_PER_INCH = 2.54

private fun number(text: String) = text.replace(',', '.').toDoubleOrNull()

/** Height, weight and experience. Out-of-range values are flagged and not saved. */
@Composable
fun BodyFields(profile: Profile, onSave: (Profile) -> Unit) {
    val metric = profile.unit == WeightUnit.KG
    val inches = profile.heightCm?.let { (it / CM_PER_INCH).roundToInt() }
    var cm by rememberSaveable(metric) { mutableStateOf(profile.heightCm?.roundToInt()?.toString().orEmpty()) }
    var feet by rememberSaveable(metric) { mutableStateOf(inches?.div(12)?.toString().orEmpty()) }
    var inch by rememberSaveable(metric) { mutableStateOf(inches?.rem(12)?.toString().orEmpty()) }
    fun weightText() = profile.weightKg?.let { String.format(Locale.ROOT, "%.0f", it / profile.unit.toKg(1.0)) }.orEmpty()
    var weight by rememberSaveable(metric) { mutableStateOf(weightText()) }
    fun parsedWeight() = number(weight)?.let(profile.unit::toKg)?.takeIf { it in 30.0..300.0 }

    fun height() = if (metric) number(cm) else number(feet)?.let { (it * 12 + (number(inch) ?: 0.0)) * CM_PER_INCH }
    fun saveHeight() = onSave(profile.copy(heightCm = height()?.takeIf { it in 120.0..230.0 }))
    // Both the builder and the Profile tab keep their text, so pick up changes made in the other or by an import.
    LaunchedEffect(profile.heightCm, metric) {
        if (height()?.takeIf { it in 120.0..230.0 } != profile.heightCm) {
            cm = profile.heightCm?.roundToInt()?.toString().orEmpty()
            feet = inches?.div(12)?.toString().orEmpty()
            inch = inches?.rem(12)?.toString().orEmpty()
        }
    }
    LaunchedEffect(profile.weightKg, metric) {
        if (parsedWeight() != profile.weightKg) weight = weightText()
    }
    val heightTyped = if (metric) cm.length >= 3 else feet.isNotEmpty()

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column {
            Choice("Sex assigned at birth", Sex.entries, { it.label }, { it == profile.sex }) { onSave(profile.copy(sex = it)) }
            Text(
                "Sets suggested weights, health guidance and the body map.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        // The labels are only units, because longer ones get cut off with large text.
        Text("Height and weight", Modifier.heading(), style = MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val bad = heightTyped && profile.heightCm == null
            if (metric) {
                NumberField("cm", cm, bad, Modifier.weight(1f)) { cm = it; saveHeight() }
            } else {
                NumberField("ft", feet, bad, Modifier.weight(1f)) { feet = it; saveHeight() }
                NumberField("in", inch, bad, Modifier.weight(1f)) { inch = it; saveHeight() }
            }
            NumberField(
                profile.unit.label, weight, weight.length >= 2 && profile.weightKg == null, Modifier.weight(1.2f),
            ) {
                weight = it
                onSave(profile.copy(weightKg = parsedWeight()))
            }
        }
        Choice("Lifting experience", Experience.entries, { it.label }, { it == profile.experience }) {
            onSave(profile.copy(experience = it))
        }
    }
}

@Composable
private fun NumberField(label: String, value: String, isError: Boolean, modifier: Modifier, onChange: (String) -> Unit) =
    OutlinedTextField(
        value, { input -> onChange(input.filter { it.isDigit() || it == '.' || it == ',' }.take(5)) },
        modifier, label = { Text(label, maxLines = 1) }, singleLine = true, isError = isError,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
    )

@Composable
fun <T> Choice(title: String, options: List<T>, label: (T) -> String, selected: (T) -> Boolean, onClick: (T) -> Unit) =
    Column {
        Text(title, Modifier.heading(), style = MaterialTheme.typography.titleMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            options.forEach { FilterChip(selected(it), { onClick(it) }, { Text(label(it)) }) }
        }
    }

private fun <T> Set<T>.toggle(item: T) = if (item in this) this - item else this + item

@Composable
fun BuilderScreen(vm: GymViewModel, onBack: () -> Unit, onBuilt: () -> Unit) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    var groups by rememberSaveable { mutableStateOf(emptySet<MuscleGroup>()) }
    var goal by rememberSaveable { mutableStateOf(Goal.MUSCLE) }
    var gear by rememberSaveable { mutableStateOf(Gear.entries.toSet()) }
    var minutes by rememberSaveable { mutableStateOf(45) }
    val height = profile.heightCm
    val weight = profile.weightKg

    Scaffold(topBar = { GymTopBar("Build a workout", onBack) }) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            BodyFields(profile, vm::saveProfile)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Target muscles", Modifier.heading(), style = MaterialTheme.typography.titleMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        val all = groups.size == trainableGroups.size
                        FilterChip(all, { groups = if (all) emptySet() else trainableGroups.toSet() }, { Text("Full body") })
                        trainableGroups.forEach {
                            FilterChip(
                                it in groups, { groups = groups.toggle(it) }, { Text(it.label) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = it.color.copy(alpha = 0.2f), selectedLabelColor = it.color,
                                ),
                            )
                        }
                    }
                }
                val muscles = groups.flatMap { it.muscles }
                listOf(false, true).forEach {
                    BodyMap(it, muscles, emptyList(), MaterialTheme.colorScheme.primary, Modifier.height(130.dp))
                }
            }
            Choice("Goal", Goal.entries, { it.label }, { it == goal }) { goal = it }
            Choice("Equipment you have", Gear.entries, { it.label }, { it in gear }) { gear = gear.toggle(it) }
            Choice("Time", listOf(30, 45, 60), { "$it min" }, { it == minutes }) { minutes = it }

            val needed = listOfNotNull(
                "height".takeIf { height == null }, "weight".takeIf { weight == null },
                "sex assigned at birth".takeIf { profile.sex == null },
                "at least one muscle group".takeIf { groups.isEmpty() },
            )
            if (needed.isNotEmpty()) {
                Text("Still needed: ${needed.joinToString(", ")}.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Button(
                {
                    vm.generate(
                        PlanRequest(
                            height!!, weight!!, profile.birthYear?.let { LocalDate.now().year - it },
                            profile.experience, goal, groups, gear, minutes, profile.unit, profile.sex!!,
                        ),
                    )
                    onBuilt()
                },
                Modifier.fillMaxWidth(), enabled = needed.isEmpty(),
            ) { Text("Build workout") }
        }
    }
}

@Composable
fun PlanScreen(vm: GymViewModel, onBack: () -> Unit, onOpenExercise: (String) -> Unit, onStarted: () -> Unit) {
    val current by vm.plan.collectAsStateWithLifecycle()
    val exercises by vm.exercises.collectAsStateWithLifecycle()
    val active by vm.active.collectAsStateWithLifecycle()
    val busy = active?.value != null
    val undo = rememberUndo()
    // Any edit clears "used", so an edited plan can be saved again.
    var savedOnce by rememberSaveable(current?.version) { mutableStateOf(false) }
    val saved = savedOnce && current?.used == true
    var noSwap by rememberSaveable(current?.version) { mutableStateOf<String?>(null) }

    Scaffold(
        snackbarHost = { SnackbarHost(undo.host) },
        topBar = {
            GymTopBar(current?.name ?: "Workout", onBack) {
                current?.let { plan ->
                    IconButton({ vm.generate(plan.request, plan.version + 1) }) {
                        Icon(Icons.Default.Refresh, "Try different exercises")
                    }
                }
            }
        },
    ) { padding ->
        val plan = current ?: return@Scaffold
        val targets = plan.items.map { Target(it.exerciseId, it.sets, it.reps, it.weightKg) }
        fun edit(id: String, change: (PlanItem) -> PlanItem) {
            vm.editPlan { items -> items.map { if (it.exerciseId == id) change(it) else it } }
        }
        LazyColumn(
            Modifier.fillMaxSize().padding(padding).imePadding(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Text(
                    "${plan.items.size} exercises · ${plan.items.sumOf { it.sets }} sets · about ${plan.minutes} min with warm-up",
                    style = MaterialTheme.typography.titleMedium,
                )
                Text(
                    "Weights are cautious estimates. If your form slips, go lighter.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (plan.missing.isNotEmpty()) {
                    Text(
                        "Not included, because your equipment has no suitable exercise: " +
                            plan.missing.joinToString(", ") { it.label } + ".",
                        Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.secondary,
                    )
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        { vm.write { startTargets(plan.name, targets) }; vm.planUsed(); onStarted() },
                        enabled = active != null && !busy && targets.isNotEmpty(),
                    ) { Text("Start now") }
                    OutlinedButton(
                        { vm.write { saveTargets(plan.name, targets) }; vm.planUsed(); savedOnce = true },
                        enabled = !saved && targets.isNotEmpty(),
                    ) { Text(if (saved) "Saved" else "Save routine") }
                }
                if (busy) Text("Finish your current workout first.", style = MaterialTheme.typography.bodySmall)
            }
            items(plan.items, key = { "${it.exerciseId}-${plan.version}" }) { item ->
                val e = exercises?.find { it.id == item.exerciseId } ?: return@items
                TargetCard(
                    e, "${item.exerciseId}-${plan.version}", item.sets, item.reps, item.weightKg, plan.request.unit,
                    onSets = { n -> edit(item.exerciseId) { it.copy(sets = n) } },
                    onReps = { n -> edit(item.exerciseId) { it.copy(reps = n) } },
                    onWeight = { kg -> edit(item.exerciseId) { it.copy(weightKg = kg) } },
                    onRemove = {
                        val index = plan.items.indexOf(item)
                        vm.editPlan { items -> items.filter { it.exerciseId != item.exerciseId } }
                        undo.offer("${e.name} removed") {
                            vm.editPlan { items ->
                                if (items.any { it.exerciseId == item.exerciseId }) items
                                else items.toMutableList().apply { add(index.coerceAtMost(size), item) }
                            }
                        }
                    },
                    onOpen = { onOpenExercise(item.exerciseId) },
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            guidance(item, e.measure), Modifier.weight(1f).padding(top = 8.dp),
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        TextButton(
                            { vm.swap(item.exerciseId) { noSwap = item.exerciseId } },
                            enabled = noSwap != item.exerciseId,
                        ) { Text(if (noSwap == item.exerciseId) "No alternative" else "Swap") }
                    }
                }
            }
            item {
                Text(
                    "Finish with 5 minutes of easy stretching. When you reach the top of the rep range on every set, " +
                        "add a little weight next time. The builder does this for you once you've logged an exercise.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            item {
                AddOrReorder(null, plan.items.mapIndexed { i, item -> i.toLong() to exercises?.find { it.id == item.exerciseId }?.name.orEmpty() }) { order ->
                    vm.editPlan { items -> order.map { items[it.toInt()] } }
                }
            }
        }
    }
}

private fun guidance(item: PlanItem, measure: Measure): String {
    val spread = if (measure == Measure.SECONDS) 10 else if (item.reps <= 6) 1 else 2
    val range = "${(item.reps - spread).coerceAtLeast(1)}–${item.reps + spread} ${if (measure == Measure.SECONDS) "seconds" else "reps"}"
    val rest = restSeconds(item.reps, measure)
    val load = when {
        item.fromHistory -> "Weight based on your last session"
        item.kind == LoadKind.BODY -> "Bodyweight"
        else -> "Weight ${item.kind.note}"
    }
    return "$load. Aim for $range, rest ${rest / 60}:${"%02d".format(rest % 60)}."
}
