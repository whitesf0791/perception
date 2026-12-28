package app.gymlog.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Card
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.LoggedExercise
import app.gymlog.data.LoggedSet
import app.gymlog.data.Measure
import app.gymlog.data.Metric
import app.gymlog.data.MuscleGroup
import app.gymlog.data.Point
import app.gymlog.data.WeekSets
import app.gymlog.data.WeightUnit
import app.gymlog.data.WorkoutFull
import app.gymlog.data.axisTicks
import app.gymlog.data.isPair
import app.gymlog.data.loggedExercises
import app.gymlog.data.metricsFor
import app.gymlog.data.record
import app.gymlog.data.series
import app.gymlog.data.weeklySets
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.WeekFields
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

private val shortDate = DateTimeFormatter.ofPattern("MMM d")

fun Metric.label(measure: Measure) = when {
    this == Metric.WEIGHT -> "Heaviest set"
    this == Metric.MAX -> "Estimated max"
    measure == Measure.REPS -> "Most reps"
    else -> "Longest"
}

/** The Progress half of the History tab. */
fun LazyListScope.progressOverview(history: List<WorkoutFull>, onOpen: (String) -> Unit) {
    item(key = "weeks") { WeeklySets(history) }
    item(key = "title") {
        Column(Modifier.padding(top = 12.dp)) {
            Text("By exercise", Modifier.heading(), style = MaterialTheme.typography.titleLarge)
            Text("Charts and personal bests.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
    items(loggedExercises(history), key = { "exercise-${it.id}" }) { ExerciseRow(it) { onOpen(it.id) } }
}

@Composable
private fun ExerciseRow(exercise: LoggedExercise, onClick: () -> Unit) = Card(onClick, Modifier.fillMaxWidth()) {
    Row(
        Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ExerciseThumb(exercise.id, exercise.muscle, "", 48.dp)
        Column(Modifier.weight(1f)) {
            Text(exercise.name, style = MaterialTheme.typography.titleMedium)
            Text(
                if (exercise.workouts == 1) "1 workout" else "${exercise.workouts} workouts",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.outline)
    }
}

private fun sets(count: Int) = if (count == 1) "1 set" else "$count sets"

@Composable
private fun WeeklySets(history: List<WorkoutFull>) {
    val today = LocalDate.now()
    val weeks = remember(history, today) {
        weeklySets(history, today, WeekFields.of(Locale.getDefault()).firstDayOfWeek, ZoneId.systemDefault())
    }
    // Counted back from this week, so it still points at the same distance after midnight on a Sunday.
    var picked by rememberSaveable { mutableStateOf<Int?>(null) }
    // Until a week is picked, show the latest one with something in it.
    val ago = picked ?: weeks.asReversed().indexOfFirst { it.total > 0 }.coerceAtLeast(0)
    val selected = weeks[weeks.lastIndex - ago]

    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text("Sets per week", Modifier.heading(), style = MaterialTheme.typography.titleLarge)
            Text(
                "Tap a week to see it by muscle.", Modifier.padding(bottom = 12.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            WeekColumns(weeks, selected) { picked = weeks.lastIndex - weeks.indexOf(it) }
            Text(
                when (ago) { 0 -> "This week"; 1 -> "Last week"; else -> "Week of ${shortDate.format(selected.start)}" } +
                    ": ${sets(selected.total)}",
                Modifier.padding(top = 16.dp, bottom = 4.dp).semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.titleMedium,
            )
            // One scale for all weeks, so bars can be compared when switching between them.
            val most = weeks.maxOf { w -> w.sets.values.maxOrNull() ?: 0 }.coerceAtLeast(1)
            MuscleGroup.entries.filter { it != MuscleGroup.NECK || weeks.any { w -> it in w.sets } }.forEach {
                MuscleBar(it.label, selected.sets[it] ?: 0, most)
            }
            Text(
                "Each set counts toward the exercise's main muscle. Cardio isn't counted.", Modifier.padding(top = 12.dp),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun WeekColumns(weeks: List<WeekSets>, selected: WeekSets, onSelect: (WeekSets) -> Unit) {
    val most = weeks.maxOf { it.total }.coerceAtLeast(1)
    Row(Modifier.fillMaxWidth()) {
        weeks.forEach { week ->
            val chosen = week == selected
            Column(
                Modifier.weight(1f).height(128.dp)
                    .selectable(chosen, role = Role.Tab) { onSelect(week) }
                    .semantics { contentDescription = "Week of ${shortDate.format(week.start)}, ${sets(week.total)}" },
                verticalArrangement = Arrangement.Bottom, horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                if (chosen) Text("${week.total}", style = MaterialTheme.typography.labelLarge, maxLines = 1, softWrap = false)
                Box(
                    Modifier.padding(horizontal = 4.dp).widthIn(max = 24.dp).fillMaxWidth()
                        .height(92.dp * week.total / most)
                        .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                        .background(if (chosen) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline),
                )
            }
        }
    }
    HorizontalDivider()
    Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        val style = MaterialTheme.typography.bodySmall
        val color = MaterialTheme.colorScheme.onSurfaceVariant
        Text(shortDate.format(weeks.first().start), style = style, color = color)
        Text("This week", style = style, color = color)
    }
}

@Composable
private fun MuscleBar(label: String, count: Int, most: Int) = Column(
    Modifier.padding(top = 8.dp).semantics(mergeDescendants = true) {},
) {
    Row {
        Text(label, Modifier.weight(1f))
        Text("$count")
    }
    // The space is kept at zero, so rows stay put between weeks.
    Box(Modifier.padding(top = 2.dp).height(8.dp)) {
        if (count > 0) {
            Box(
                Modifier.fillMaxWidth(count / most.toFloat()).fillMaxHeight()
                    .clip(RoundedCornerShape(topEnd = 4.dp, bottomEnd = 4.dp)).background(MaterialTheme.colorScheme.primary),
            )
        }
    }
}

@Composable
fun ExerciseProgressScreen(vm: GymViewModel, id: String, onBack: () -> Unit) {
    val logged by remember(id) { vm.dao.loggedSets(id) }.collectAsStateWithLifecycle(null)
    val history by vm.history.collectAsStateWithLifecycle()
    val profile by vm.profile.collectAsStateWithLifecycle()
    // From the history, because a deleted custom exercise only exists there.
    val name = history?.firstNotNullOfOrNull { w -> w.items.find { it.exercise.exerciseId == id }?.exercise?.name }
    Scaffold(topBar = { GymTopBar(name.orEmpty(), onBack) }) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (name != null) item { Text(name, style = MaterialTheme.typography.headlineSmall) }
            logged?.let { exerciseProgress(id, it, profile.unit) }
        }
    }
}

/** Personal bests, the chart, and every workout as text. */
fun LazyListScope.exerciseProgress(id: String, logged: List<LoggedSet>, unit: WeightUnit) {
    if (logged.isEmpty()) {
        item { Text("Not logged yet.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        return
    }
    item { ProgressPanel(id, logged, unit) }
    items(logged.groupBy { it.workoutId }.values.toList()) { sets ->
        Text(formatDate(sets.first().startedAt), style = MaterialTheme.typography.labelLarge)
        Text(sets.joinToString(", ") { formatSet(it, unit) })
    }
}

private fun WeightUnit.whole(kg: Double) = "${(kg / toKg(1.0)).roundToInt()} $label"

@Composable
private fun ProgressPanel(id: String, logged: List<LoggedSet>, unit: WeightUnit) {
    val metrics = remember(logged) { metricsFor(logged) }
    var chosen by rememberSaveable { mutableStateOf(metrics.first()) }
    val metric = chosen.takeIf { it in metrics } ?: metrics.first()
    val measure = logged.first().measure
    val points = remember(logged, metric) { series(logged, metric) }

    fun text(point: Point, metric: Metric) =
        if (metric == Metric.MAX) unit.whole(point.value) else formatSet(point.set, unit)

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column {
            Text("Personal bests", Modifier.heading(), style = MaterialTheme.typography.titleMedium)
            if (metrics.size > 1) Text("Tap one to chart it.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            metrics.forEach { m ->
                val best = remember(logged, m) { record(logged, m) }
                val on = m == metric
                Column(
                    Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(16.dp))
                        .background(if (on) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHighest)
                        .selectable(on, enabled = metrics.size > 1, role = Role.Tab) { chosen = m }.padding(16.dp),
                ) {
                    val color = if (on) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface
                    Text(m.label(measure), style = MaterialTheme.typography.labelLarge, color = color)
                    Text(text(best, m), style = MaterialTheme.typography.titleLarge, color = color)
                    Text(formatDate(best.set.startedAt), style = MaterialTheme.typography.bodySmall, color = color)
                }
            }
        }
        val notes = listOfNotNull(
            "Estimated max is the most you could probably lift once, worked out from sets of 12 reps or fewer."
                .takeIf { metric == Metric.MAX },
            "Weights are for one of the pair.".takeIf { isPair(id) && metric != Metric.COUNT },
        )
        if (notes.isNotEmpty()) {
            Text(
                notes.joinToString(" "), style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (points.size < 2) {
            Text("The chart starts with your second workout.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    var index by rememberSaveable(metric, points.size) { mutableStateOf(points.lastIndex) }
                    val point = points[index]
                    val scale = if (metric == Metric.COUNT) 1.0 else unit.toKg(1.0)
                    val axis = when {
                        metric != Metric.COUNT -> unit.label
                        measure == Measure.REPS -> "reps"
                        measure == Measure.SECONDS -> "seconds"
                        else -> "minutes"
                    }
                    Text("${metric.label(measure)} by workout, $axis", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "${formatDate(point.set.startedAt)}: ${text(point, metric)}",
                        Modifier.padding(top = 4.dp, bottom = 12.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    LineChart(
                        points.map { it.set.startedAt }, points.map { it.value / scale }, index,
                        "Chart of ${points.size} workouts, from ${text(points.first(), metric)} to ${text(points.last(), metric)}. " +
                            "Every workout is listed below.",
                    ) { index = it }
                }
            }
        }
        Text("Every workout", Modifier.heading(), style = MaterialTheme.typography.titleMedium)
    }
}

/** A line over time. Tap or drag sideways to pick a point. */
@Composable
private fun LineChart(times: List<Long>, values: List<Double>, selected: Int, description: String, onSelect: (Int) -> Unit) {
    val ticks = remember(values) { axisTicks(values.min(), values.max()) }
    val measurer = rememberTextMeasurer()
    val style = MaterialTheme.typography.bodySmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val labels = ticks.map { measurer.measure(it.roundToInt().toString(), style) }
    val line = MaterialTheme.colorScheme.primary
    val grid = MaterialTheme.colorScheme.outlineVariant
    val marker = MaterialTheme.colorScheme.outline
    val surface = MaterialTheme.colorScheme.surfaceContainerHighest
    val gutter = labels.maxOf { it.size.width }

    // Shared by drawing and touch, in pixels.
    fun x(i: Int, width: Float, edge: Float): Float {
        val span = times.last() - times.first()
        val at = if (span > 0) (times[i] - times.first()) / span.toFloat() else i / times.lastIndex.toFloat()
        return gutter + 2 * edge + at * (width - gutter - 3 * edge)
    }

    Canvas(
        Modifier.fillMaxWidth().height(200.dp).semantics { contentDescription = description }
            .pointerInput(times) {
                val edge = 6.dp.toPx()
                fun pick(at: Offset) = onSelect(times.indices.minBy { abs(x(it, size.width.toFloat(), edge) - at.x) })
                detectTapGestures { pick(it) }
            }
            .pointerInput(times) {
                val edge = 6.dp.toPx()
                fun pick(at: Offset) = onSelect(times.indices.minBy { abs(x(it, size.width.toFloat(), edge) - at.x) })
                // Sideways only, so the page still scrolls when a swipe starts on the chart.
                detectHorizontalDragGestures(onDragStart = ::pick) { change, _ -> pick(change.position) }
            },
    ) {
        val edge = 6.dp.toPx()
        val inset = labels.maxOf { it.size.height } / 2f
        val bottom = size.height - inset
        fun y(value: Double) = (bottom - (value - ticks.first()) / (ticks.last() - ticks.first()) * (bottom - inset)).toFloat()

        ticks.forEachIndexed { i, tick ->
            drawLine(grid, Offset(gutter + edge, y(tick)), Offset(size.width, y(tick)), 1.dp.toPx())
            drawText(labels[i], topLeft = Offset((gutter - labels[i].size.width).toFloat(), y(tick) - labels[i].size.height / 2f))
        }
        val at = values.indices.map { Offset(x(it, size.width, edge), y(values[it])) }
        drawLine(marker, Offset(at[selected].x, inset), Offset(at[selected].x, bottom), 1.dp.toPx())
        val path = Path().apply { at.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) } }
        drawPath(path, line, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        // Dots only while they have room to be told apart.
        if (size.width / at.size > 24.dp.toPx()) {
            at.forEach { drawCircle(surface, 6.dp.toPx(), it); drawCircle(line, 4.dp.toPx(), it) }
        }
        drawCircle(surface, 8.dp.toPx(), at[selected])
        drawCircle(line, 6.dp.toPx(), at[selected])
    }
    Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        listOf(times.first(), times.last()).forEach {
            Text(formatShortDate(it), style = style)
        }
    }
}
