package app.gymlog.ui

import android.content.Context
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Matrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.gymlog.data.ARM
import app.gymlog.data.Hold
import app.gymlog.data.Illustration
import app.gymlog.data.LEG
import app.gymlog.data.Load
import app.gymlog.data.Movement
import app.gymlog.data.Pose
import app.gymlog.data.Pt
import app.gymlog.data.Sex
import app.gymlog.data.TORSO
import app.gymlog.data.Tempo
import app.gymlog.data.Zone
import app.gymlog.data.bodyRegions
import app.gymlog.data.groupOf
import app.gymlog.data.illustrations
import app.gymlog.data.joint
import app.gymlog.data.lerp
import app.gymlog.data.pt
import kotlin.math.abs
import kotlin.math.max
import org.json.JSONObject

// ---- Exercise figures ----

private fun Pt.o() = Offset(x, y)
private fun Pt.mirrored() = Pt(100 - x, y)

/** [edge] matches the background, to separate limbs from what is behind them. */
private class FigureColors(val body: Color, val far: Color, val accent: Color, val gear: Color, val edge: Color)

/** [arrow] shows where the weight goes from here. */
@Composable
fun Figure(art: Illustration, progress: Float, accent: Color, modifier: Modifier = Modifier, arrow: Boolean = false) {
    val scheme = MaterialTheme.colorScheme
    val body = scheme.onSurface.copy(alpha = 1f)
    // Accents are pale in dark mode, so the body has to be dim for them to stand out.
    val dark = scheme.surface.luminance() < 0.5f
    val colors = FigureColors(
        body = androidx.compose.ui.graphics.lerp(scheme.surface, body, if (dark) 0.4f else 0.72f),
        far = androidx.compose.ui.graphics.lerp(scheme.surface, body, if (dark) 0.24f else 0.42f),
        accent = accent, gear = scheme.outline,
        edge = accent.copy(alpha = 0.12f).compositeOver(scheme.surface),
    )
    Canvas(modifier) {
        val scale = size.minDimension / 108
        withTransform({
            translate((size.width - 108 * scale) / 2, (size.height - 108 * scale) / 2)
            scale(scale, scale, Offset.Zero)
            translate(4f, 11f)
        }) {
            drawFigure(art, art.movement.at(progress), colors)
            if (arrow) drawArrow(art.movement, colors)
        }
    }
}

private fun DrawScope.segment(a: Pt, b: Pt, color: Color, width: Float) =
    drawLine(color, a.o(), b.o(), width, StrokeCap.Round)

/** A limb section that narrows from [ra] to [rb]. */
private fun DrawScope.taper(a: Pt, ra: Float, b: Pt, rb: Float, color: Color) {
    val along = b - a
    val across = Pt(-along.y, along.x) * (1 / max(along.length, 0.01f))
    val points = listOf(a + across * ra, b + across * rb, b - across * rb, a - across * ra)
    drawPath(Path().apply { moveTo(points[0].x, points[0].y); points.drop(1).forEach { lineTo(it.x, it.y) }; close() }, color)
    drawCircle(color, ra, a.o())
    drawCircle(color, rb, b.o())
}

/** The side of a limb that its middle joint points toward: kneecap or elbow. */
private fun outer(a: Pt, b: Pt, bend: Int) = (b - a).let { Pt(it.y, -it.x) * (bend / max(it.length, 0.01f)) }

/** A muscle along part of a limb section, pushed to one side of it. */
private fun DrawScope.muscle(a: Pt, b: Pt, from: Float, to: Float, side: Pt, width: Float, color: Color) =
    segment(lerp(a, b, from) + side, lerp(a, b, to) + side, color, width)

private fun DrawScope.leg(hip: Pt, foot: Pt, bend: Int, color: Color, edge: Color? = null, toes: Pt? = null) {
    val knee = joint(hip, foot, LEG, bend)
    // Flat on the ground when low, otherwise square to the shin.
    val shin = foot - knee
    val toe = toes ?: (foot + if (foot.y >= 85) pt(7.5, 1.5) else Pt(shin.y, -shin.x) * (7.5f / shin.length))
    for ((grow, c) in listOf(1.1f to edge, 0f to color)) {
        if (c == null) continue
        taper(hip, 4.9f + grow, knee, 3.5f + grow, c)
        taper(knee, 3.5f + grow, foot, 2.3f + grow, c)
        taper(foot, 2.6f + grow, toe, 1.9f + grow, c)
    }
}

private fun DrawScope.arm(shoulder: Pt, hand: Pt, bend: Int, color: Color, edge: Color? = null) {
    val elbow = joint(shoulder, hand, ARM, bend)
    for ((grow, c) in listOf(1.1f to edge, 0f to color)) {
        if (c == null) continue
        taper(shoulder, 3.7f + grow, elbow, 2.7f + grow, c)
        taper(elbow, 2.7f + grow, hand, 2f + grow, c)
        drawCircle(c, 2.7f + grow, hand.o())
    }
}

private fun DrawScope.armMuscles(shoulder: Pt, hand: Pt, bend: Int, works: Set<Zone>, color: Color) {
    val elbow = joint(shoulder, hand, ARM, bend)
    val back = outer(shoulder, elbow, bend)
    if (Zone.TRICEPS in works) muscle(shoulder, elbow, 0.2f, 0.9f, back * 1.1f, 4f, color)
    if (Zone.BICEPS in works) muscle(shoulder, elbow, 0.2f, 0.9f, back * -1.1f, 4f, color)
    if (Zone.SHOULDERS in works) taper(shoulder, 4.2f, lerp(shoulder, elbow, 0.4f), 2.6f, color)
}

private fun DrawScope.drawFigure(art: Illustration, pose: Pose, c: FigureColors) {
    val m = art.movement
    if (m.floor) segment(pt(2, 93), pt(98, 93), c.gear.copy(alpha = 0.5f), 1.2f)
    // Pads are thicker than the legs that hold them up.
    m.props.forEach { segment(it.from, it.to, c.gear, if (it.to.y > 90 || m.hold == Hold.HAND && !m.floor) 2.4f else 4.2f) }
    m.cable?.let { segment(it, pose.hand, c.gear, 1f) }

    if (m.front) {
        val shoulder = pose.shoulder + pt(8, 0)
        val hip = pose.hip + pt(4, 0)
        for (side in listOf<(Pt) -> Pt>({ it }, { it.mirrored() })) {
            val flip = if (side(shoulder) == shoulder) 1 else -1
            leg(side(hip), side(pose.foot), flip, c.body, toes = side(pose.foot + pt(4, 2)))
        }
        val torso = Path().apply {
            moveTo(shoulder.x, shoulder.y); lineTo(hip.x + 0.5f, hip.y - 9); lineTo(hip.x + 1, hip.y)
            lineTo(hip.mirrored().x - 1, hip.y); lineTo(hip.mirrored().x - 0.5f, hip.y - 9)
            lineTo(shoulder.mirrored().x, shoulder.y); close()
        }
        drawPath(torso, c.body)
        drawPath(torso, c.body, style = Stroke(6f, join = StrokeJoin.Round))
        segment(pose.shoulder, pose.head, c.body, 5f)
        drawCircle(c.body, 6.3f, pose.head.o())
        if (art.load == Load.BARBELL) {
            segment(Pt(8f, pose.hand.y), Pt(92f, pose.hand.y), c.gear, 2f)
            for (x in listOf(12f, 88f)) segment(Pt(x, pose.hand.y - 8), Pt(x, pose.hand.y + 8), c.gear, 4f)
        } else {
            load(art.load, pose.hand, c)
            load(art.load, pose.hand.mirrored(), c)
        }
        arm(shoulder, pose.hand, -1, c.body, c.edge)
        arm(shoulder.mirrored(), pose.hand.mirrored(), 1, c.body, c.edge)
        armMuscles(shoulder, pose.hand, -1, m.works, c.accent)
        armMuscles(shoulder.mirrored(), pose.hand.mirrored(), 1, m.works, c.accent)
        return
    }

    // Far side first, so the near side overlaps it. Paired limbs are shifted a little to show there are two.
    val depth = pt(2.6, -1)
    if (pose.foot2 == pose.foot) leg(pose.hip + depth, pose.foot + depth, m.kneeBend, c.far, toes = m.toes?.plus(depth))
    else leg(pose.hip, pose.foot2, m.kneeBend, c.far)
    if (pose.hand2 == pose.hand) arm(pose.shoulder + depth, pose.hand + depth, -1, c.far)
    else arm(pose.shoulder, pose.hand2, -1, c.far)

    val up = (pose.shoulder - pose.hip) * (1 / TORSO)
    val front = Pt(-up.y, up.x)
    fun on(along: Float, across: Float) = pose.hip + up * (TORSO * along) + front * across

    // Chest and hips fuller than the waist. The stroke rounds it off.
    val torso = Path().apply {
        val hipBack = on(0f, -2.6f); moveTo(hipBack.x, hipBack.y)
        fun curve(by: Pt, to: Pt) = quadraticTo(by.x, by.y, to.x, to.y)
        curve(on(0.45f, -0.8f), on(0.95f, -2.4f))
        curve(on(1.08f, 0f), on(0.95f, 2f))
        curve(on(0.72f, 4.4f), on(0.45f, 1.6f))
        curve(on(0.2f, 1.4f), on(0f, 1.8f))
        close()
    }
    drawPath(torso, c.body)
    drawPath(torso, c.body, style = Stroke(5.6f, join = StrokeJoin.Round))
    segment(pose.shoulder, pose.head, c.body, 4.8f)
    drawCircle(c.body, 6.3f, pose.head.o())
    // The nose shows which way the figure faces.
    drawCircle(c.body, 1.7f, (pose.head + front * 6f).o())
    if (Zone.CHEST in m.works) segment(on(0.66f, 3f), on(0.84f, 2.8f), c.accent, 5f)
    if (Zone.ABS in m.works) segment(on(0.2f, 1.8f), on(0.7f, 2.6f), c.accent, 5f)
    if (Zone.BACK in m.works) segment(on(0.48f, -1.8f), on(0.88f, -2.6f), c.accent, 5f)
    if (Zone.LOWER_BACK in m.works) segment(on(0.2f, -1.6f), on(0.62f, -1.5f), c.accent, 5f)

    leg(pose.hip, pose.foot, m.kneeBend, c.body, c.edge, m.toes)
    // The leg's outline would otherwise cut the hips off from the torso.
    taper(on(0.02f, 0f), 4.4f, on(0.2f, -0.2f), 3.6f, c.body)
    val knee = joint(pose.hip, pose.foot, LEG, m.kneeBend)
    val thighFront = outer(pose.hip, knee, m.kneeBend)
    if (Zone.QUADS in m.works) muscle(pose.hip, knee, 0.2f, 0.88f, thighFront * 1.5f, 4.8f, c.accent)
    if (Zone.HAMSTRINGS in m.works) muscle(pose.hip, knee, 0.25f, 0.88f, thighFront * -1.5f, 4.6f, c.accent)
    if (Zone.CALVES in m.works) muscle(knee, pose.foot, 0.14f, 0.55f, outer(knee, pose.foot, m.kneeBend) * -1.2f, 4.4f, c.accent)
    if (Zone.GLUTES in m.works) drawCircle(c.accent, 3.9f, on(0.02f, -1.9f).o())

    val held = when (m.hold) {
        Hold.HAND -> pose.hand
        Hold.SHOULDER -> pose.shoulder + pt(-3, -2)
        Hold.HIP -> pose.hip + pt(1, -8)
        Hold.FOOT -> pose.foot
    }
    load(art.load, held, c)
    arm(pose.shoulder, pose.hand, -1, c.body, c.edge)
    armMuscles(pose.shoulder, pose.hand, -1, m.works, c.accent)
}

/** A dashed arrow beside the figure, following the path the load takes. */
private fun DrawScope.drawArrow(m: Movement, c: FigureColors) {
    val path = (0..12).map { m.loadPoint(m.at(it / 12f)) }
    val move = path.last() - path.first()
    // Clear of the figure, as checked by eye in the sheet ArtTest renders.
    val shift = when (m) {
        Movement.BODY_SQUAT -> pt(-17, -4)
        Movement.LEG_PRESS -> pt(-14, -12)
        Movement.LEG_CURL -> pt(4, -13)
        Movement.HIP_THRUST -> pt(2, -30)
        Movement.GLUTE_BRIDGE -> pt(0, -19)
        Movement.DIP -> pt(-20, 0)
        Movement.LATERAL_RAISE -> pt(12, -2)
        Movement.OVERHEAD_EXTENSION -> pt(-10, -6)
        Movement.CRUNCH -> pt(2, -22)
        Movement.SUPERMAN -> pt(0, -17)
        Movement.LEG_RAISE -> pt(11, 0)
        Movement.DEADLIFT -> pt(28, 0)
        Movement.BENT_ROW, Movement.ONE_ARM_ROW -> pt(21, 0)
        else -> if (abs(move.y) >= abs(move.x)) pt(17, 0) else pt(0, -15)
    }
    val line = path.map { it + shift }
    val tip = line.last()
    val back = (line[line.size - 3] - tip).let { it * (5.5f / max(it.length, 0.01f)) }
    val side = Pt(-back.y, back.x) * 0.7f
    drawPath(
        Path().apply { moveTo(line[0].x, line[0].y); line.drop(1).dropLast(1).forEach { lineTo(it.x, it.y) } },
        c.accent, style = Stroke(1.8f, cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 3.6f))),
    )
    drawPath(
        Path().apply { moveTo(tip.x, tip.y); (tip + back + side).let { lineTo(it.x, it.y) }; (tip + back - side).let { lineTo(it.x, it.y) }; close() },
        c.accent,
    )
}

private fun DrawScope.load(load: Load, at: Pt, c: FigureColors) {
    when (load) {
        Load.NONE -> Unit
        Load.BARBELL -> {
            drawCircle(c.gear.copy(alpha = 0.35f), 11f, at.o())
            drawCircle(c.gear, 11f, at.o(), style = Stroke(2f))
            drawCircle(c.gear.copy(alpha = 0.6f), 6.5f, at.o(), style = Stroke(1f))
            drawCircle(c.gear, 2.5f, at.o())
        }
        Load.DUMBBELL -> {
            segment(at - pt(5, 0), at + pt(5, 0), c.gear, 2.5f)
            for (dx in listOf(-5, 5)) segment(at + pt(dx, -3), at + pt(dx, 3), c.gear, 4f)
        }
        Load.KETTLEBELL -> {
            drawCircle(c.gear, 3.5f, (at + pt(0, 2)).o(), style = Stroke(2f))
            drawCircle(c.gear, 6f, (at + pt(0, 9)).o())
        }
        Load.HANDLE -> segment(at - pt(3, 0), at + pt(3, 0), c.gear, 4f)
        Load.ROLLER -> drawCircle(c.gear, 4f, (at + pt(0, -5)).o())
        Load.SLED -> {
            // The platform sits square to the 45-degree push direction, just past the soles.
            val sole = at + pt(3, -3)
            segment(sole + pt(-11, -11), sole + pt(11, 11), c.gear, 4f)
        }
    }
}

/** Start and halfway positions side by side, with an optional looping view of the movement. */
@Composable
fun FigurePanel(art: Illustration, name: String, accent: Color) {
    var playing by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
        when {
            art.movement.still -> Frame("Hold this position", name, accent, Modifier.fillMaxWidth(0.6f)) { Figure(art, 0f, accent, it) }
            playing -> {
                val tempo = remember(art.movement) { Tempo(art.movement) }
                val time by rememberInfiniteTransition(label = "rep").animateFloat(
                    0f, tempo.length.toFloat(), infiniteRepeatable(tween(tempo.length, easing = LinearEasing)), label = "rep",
                )
                val beat = tempo.at(time)
                val half = if (beat.effort) art.movement.effort else art.movement.release
                val seconds = if (beat.seconds == 1) "1 second" else "${beat.seconds} seconds"
                Frame("$half, $seconds", name, accent, Modifier.fillMaxWidth(0.7f), "Full movement") {
                    Figure(art, beat.progress, accent, it)
                }
            }
            else -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Frame("Start", name, accent, Modifier.weight(1f)) { Figure(art, 0f, accent, it, arrow = true) }
                Frame("Halfway", name, accent, Modifier.weight(1f)) { Figure(art, 1f, accent, it) }
            }
        }
        Text(
            "Color shows the main muscles.",
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (!art.movement.still) {
            FilledTonalButton({ playing = !playing }) { Text(if (playing) "Show positions" else "Play movement") }
        }
    }
}

@Composable
private fun Frame(
    caption: String, name: String, accent: Color, modifier: Modifier, description: String = caption,
    content: @Composable (Modifier) -> Unit,
) = Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
    Box(
        Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(20.dp))
            .background(accent.copy(alpha = 0.12f))
            .semantics { contentDescription = "Diagram of $name: $description" }
            .padding(8.dp),
    ) { content(Modifier.fillMaxWidth().aspectRatio(1f)) }
    Text(caption, Modifier.padding(top = 4.dp), style = MaterialTheme.typography.labelLarge)
}

/** The exercise's diagram when it has one, otherwise an icon for its equipment. */
@Composable
fun ExerciseThumb(id: String, muscle: String, equipment: String, size: Dp = 56.dp) {
    val accent = groupOf(muscle).color
    val art = illustrations[id]
    Box(
        Modifier.size(size).clip(RoundedCornerShape(14.dp)).background(accent.copy(alpha = 0.14f)),
        contentAlignment = Alignment.Center,
    ) {
        if (art != null) Figure(art, if (art.movement == Movement.DEADLIFT) 0f else 0.85f, accent, Modifier.size(size - 6.dp))
        else Icon(equipmentIcon(equipment), null, Modifier.size(size / 2), tint = accent)
    }
}

// ---- Muscle map ----

/** Outlines from react-native-body-highlighter (MIT, see assets/body-LICENSE.txt). */
class BodyArt(val front: Map<String, Path>, val back: Map<String, Path>)

val LocalBodyArt = staticCompositionLocalOf<BodyArt?> { null }

fun loadBodyArt(context: Context, sex: Sex?): BodyArt {
    val female = sex == Sex.FEMALE
    val json = JSONObject(context.assets.open(if (female) "body-female.json" else "body.json").bufferedReader().use { it.readText() })
    fun side(name: String, offsetX: Float) = json.getJSONObject(name).let { parts ->
        parts.keys().asSequence().associateWith { slug ->
            val paths = parts.getJSONArray(slug)
            Path().apply {
                repeat(paths.length()) { addPath(PathParser().parsePathString(paths.getString(it)).toPath()) }
                translate(Offset(-offsetX, 0f))
            }
        }
    }
    if (female) return BodyArt(side("front", 0f).fitted(), side("back", 0f).fitted())
    return BodyArt(side("front", 0f), side("back", 724f))
}

/** Scales and centers an outline in the map's 724 x 1448 frame; the female ones are drawn at other offsets and sizes. */
private fun Map<String, Path>.fitted() = apply {
    val all = values.map { it.getBounds() }
    val (left, right) = all.minOf { it.left } to all.maxOf { it.right }
    val (top, bottom) = all.minOf { it.top } to all.maxOf { it.bottom }
    val scale = minOf(1390 / (bottom - top), 700 / (right - left))
    val matrix = Matrix().apply {
        translate(362f, 724f)
        scale(scale, scale)
        translate(-(left + right) / 2, -(top + bottom) / 2)
    }
    values.forEach { it.transform(matrix) }
}

@Composable
fun BodyMap(
    back: Boolean, primary: Collection<String>, secondary: Collection<String>, accent: Color,
    modifier: Modifier = Modifier, base: Color = MaterialTheme.colorScheme.outlineVariant,
) {
    val art = LocalBodyArt.current
    val strong = primary.flatMap(::bodyRegions).toSet()
    val weak = secondary.flatMap(::bodyRegions).toSet() - strong
    Canvas(modifier.aspectRatio(0.5f)) {
        val parts = (if (back) art?.back else art?.front) ?: return@Canvas
        withTransform({ scale(size.width / 724, size.height / 1448, Offset.Zero) }) {
            parts.forEach { (slug, path) ->
                drawPath(path, if (slug in strong) accent else base)
                if (slug in weak) drawPath(path, accent.copy(alpha = 0.45f))
            }
        }
    }
}

// ---- Icons ----

private fun icon(name: String, path: String) = ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f)
    .addPath(PathParser().parsePathString(path).toNodes(), PathFillType.EvenOdd, fill = SolidColor(Color.Black))
    .build()

val DumbbellIcon = icon("dumbbell", "M2 10h2v4H2z M4 7h4v10H4z M8 11h8v2H8z M16 7h4v10h-4z M20 10h2v4h-2z")
val BodyIcon = icon("body", "M12 2a2.5 2.5 0 1 0 .01 0z M5 8.5h14v2h-4.500V22h-1.800v-6h-1.400v6H9.500V10.500H5z")
private val BarbellIcon = icon("barbell", "M1 11h22v2H1z M4 6h3v5H4z M4 13h3v5H4z M8 8h2v3H8z M8 13h2v3H8z M14 8h2v3h-2z M14 13h2v3h-2z M17 6h3v5h-3z M17 13h3v5h-3z")
private val KettlebellIcon = icon("kettlebell", "M7.500 10 L8.500 3h7l1 7h-2.200l-.7 -5h-3.200l-.7 5z M12 9.500a6 6 0 1 0 .01 0z")
private val CableIcon = icon("cable", "M4 2h16v2H4z M11.200 4h1.600v7h-1.600z M12 10l7 10H5z M12 13.500L8.800 18h6.400z")
private val MachineIcon = icon("machine", "M3 2h2v20H3z M19 2h2v20h-2z M5 3h14v2H5z M11 5h2v4h-2z M7 9h10v2.500H7z M7 12.500h10V15H7z M7 16h10v2.500H7z")
private val BandIcon = icon("band", "M12 4a10 8 0 1 0 .01 0z M12 7a7 5 0 1 1 -.01 0z")
private val BallIcon = icon("ball", "M12 2a10 10 0 1 0 .01 0z M4.500 11h15v2h-15z")
private val RollerIcon = icon("roller", "M5 8h14a4 4 0 0 1 0 8H5a4 4 0 0 1 0 -8z M5 10.500a1.500 1.500 0 1 0 .01 0z")

private val PulseIcon = icon("pulse", "M12 21C5 15 2 12 2 8a5 5 0 0 1 10 -2a5 5 0 0 1 10 2c0 4 -3 7 -10 13z M4.500 10.500v1.600h4l1.500 -3l2.500 5.500l2 -4h5v-1.600h-6l-1 2l-2.500 -5.500l-2.500 5z")
private val ShieldIcon = icon("shield", "M12 2l8 3v6c0 5 -3.500 9 -8 11c-4.500 -2 -8 -6 -8 -11V5z M11 7v4H7v2h4v4h2v-4h4v-2h-4V7z")
private val DropIcon = icon("drop", "M12 2c4 5.500 6.500 8.500 6.500 12.500a6.500 6.500 0 0 1 -13 0C5.500 10.500 8 7.500 12 2z")
private val ClipboardIcon = icon("clipboard", "M9 2h6v2h4v18H5V4h4z M8 9v2h8V9z M8 13v2h8v-2z M8 17v2h5v-2z")
private val GlassIcon = icon("glass", "M4 3h16l-7 9v7h4v2H7v-2h4v-7z")
private val FaceIcon = icon("face", "M12 2a10 10 0 1 0 .01 0z M8 8a1.500 1.500 0 1 0 .01 0z M16 8a1.500 1.500 0 1 0 .01 0z M7.500 14.500h9v2h-9z")
private val PillIcon = icon("pill", "M8 7h8a5 5 0 0 1 0 10H8a5 5 0 0 1 0 -10z M12.500 9v6H16a3 3 0 0 0 0 -6z")
private val SunIcon = icon("sun", "M12 7a5 5 0 1 0 .01 0z M11 1h2v4h-2z M11 19h2v4h-2z M1 11h4v2H1z M19 11h4v2h-4z M4 5.400L5.400 4l2.800 2.800l-1.400 1.400z M15.800 17.200l1.400 -1.400L20 18.600L18.600 20z M4 18.600l2.800 -2.800l1.400 1.400L5.400 20z M15.800 6.800L18.600 4L20 5.400l-2.800 2.800z")

/** Picks a picture from the topic's title, with a clipboard for anything unrecognized. */
fun healthIcon(title: String): ImageVector {
    fun about(vararg words: String) = words.any { title.contains(it, ignoreCase = true) }
    return when {
        about("blood pressure", "heart") -> PulseIcon
        about("vaccin", "violence") -> ShieldIcon
        about("hiv", "hepatitis", "syphilis", "diabetes", "chlamydia") -> DropIcon
        about("alcohol") -> GlassIcon
        about("anxiety", "depression") -> FaceIcon
        about("drug", "birth control", "folic") -> PillIcon
        about("skin") -> SunIcon
        about("weight") -> DumbbellIcon
        about("falling") -> BodyIcon
        else -> ClipboardIcon
    }
}

fun equipmentIcon(equipment: String) = when (equipment) {
    "barbell", "e-z curl bar" -> BarbellIcon
    "dumbbell" -> DumbbellIcon
    "kettlebells" -> KettlebellIcon
    "cable" -> CableIcon
    "machine" -> MachineIcon
    "bands" -> BandIcon
    "medicine ball", "exercise ball" -> BallIcon
    "foam roll" -> RollerIcon
    "body only" -> BodyIcon
    else -> DumbbellIcon
}
