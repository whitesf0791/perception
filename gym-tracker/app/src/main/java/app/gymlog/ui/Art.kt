package app.gymlog.ui

import android.content.Context
import androidx.compose.animation.core.RepeatMode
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
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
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
import app.gymlog.data.Part
import app.gymlog.data.Pose
import app.gymlog.data.Pt
import app.gymlog.data.bodyRegions
import app.gymlog.data.groupOf
import app.gymlog.data.Sex
import app.gymlog.data.illustrations
import app.gymlog.data.joint
import app.gymlog.data.pt
import org.json.JSONObject

// ---- Exercise figures ----

private fun Pt.o() = Offset(x, y)
private fun Pt.mirrored() = Pt(100 - x, y)

private class FigureColors(val body: Color, val far: Color, val accent: Color, val gear: Color)

@Composable
fun Figure(art: Illustration, progress: Float, accent: Color, modifier: Modifier = Modifier) {
    val scheme = MaterialTheme.colorScheme
    val body = scheme.onSurface.copy(alpha = 1f)
    val colors = FigureColors(
        body = androidx.compose.ui.graphics.lerp(scheme.surface, body, 0.72f),
        far = androidx.compose.ui.graphics.lerp(scheme.surface, body, 0.42f),
        accent = accent, gear = scheme.outline,
    )
    Canvas(modifier) {
        val scale = size.minDimension / 108
        withTransform({
            translate((size.width - 108 * scale) / 2, (size.height - 108 * scale) / 2)
            scale(scale, scale, Offset.Zero)
            translate(4f, 11f)
        }) { drawFigure(art, art.movement.at(progress), colors) }
    }
}

private fun DrawScope.segment(a: Pt, b: Pt, color: Color, width: Float) =
    drawLine(color, a.o(), b.o(), width, StrokeCap.Round)

private fun DrawScope.limb(root: Pt, target: Pt, bone: Float, bend: Int, color: Color) {
    val middle = joint(root, target, bone, bend)
    segment(root, middle, color, 6.5f)
    segment(middle, target, color, 5.5f)
}

/** Flat on the ground when low, otherwise square to the shin. */
private fun DrawScope.foot(knee: Pt, ankle: Pt, color: Color, toes: Pt? = null) {
    val shin = ankle - knee
    val toe = if (ankle.y >= 85) pt(7, 1.5) else Pt(shin.y, -shin.x) * (7 / shin.length)
    segment(ankle, toes ?: (ankle + toe), color, 4.5f)
}

private fun DrawScope.drawFigure(art: Illustration, pose: Pose, c: FigureColors) {
    val m = art.movement
    fun color(part: Part) = if (part in m.works) c.accent else c.body
    if (m.floor) segment(pt(2, 93), pt(98, 93), c.gear.copy(alpha = 0.5f), 1.2f)
    m.props.forEach { segment(it.from, it.to, c.gear, 3f) }
    m.cable?.let { segment(it, pose.hand, c.gear, 1f) }

    if (m.front) {
        val shoulder = pose.shoulder + pt(8, 0)
        val hip = pose.hip + pt(4, 0)
        for (side in listOf<(Pt) -> Pt>({ it }, { it.mirrored() })) {
            val flip = if (side(shoulder) == shoulder) 1 else -1
            limb(side(hip), side(pose.foot), LEG, flip, color(Part.LEG))
            segment(side(pose.foot), side(pose.foot + pt(4, 2)), color(Part.LEG), 4.5f)
        }
        val torso = Path().apply {
            moveTo(shoulder.x, shoulder.y); lineTo(hip.x, hip.y)
            lineTo(hip.mirrored().x, hip.y); lineTo(shoulder.mirrored().x, shoulder.y); close()
        }
        drawPath(torso, color(Part.TORSO))
        drawPath(torso, color(Part.TORSO), style = Stroke(6f, join = androidx.compose.ui.graphics.StrokeJoin.Round))
        drawCircle(c.body, 6.5f, pose.head.o())
        limb(shoulder, pose.hand, ARM, -1, color(Part.ARM))
        limb(shoulder.mirrored(), pose.hand.mirrored(), ARM, 1, color(Part.ARM))
        if (art.load == Load.BARBELL) {
            segment(Pt(8f, pose.hand.y), Pt(92f, pose.hand.y), c.gear, 2f)
            for (x in listOf(12f, 88f)) segment(Pt(x, pose.hand.y - 8), Pt(x, pose.hand.y + 8), c.gear, 4f)
        } else {
            load(art.load, pose.hand, pose, c)
            load(art.load, pose.hand.mirrored(), pose, c)
        }
        return
    }

    // Far side first, so the near side overlaps it.
    if (pose.foot2 != pose.foot) {
        limb(pose.hip, pose.foot2, LEG, m.kneeBend, c.far)
        foot(joint(pose.hip, pose.foot2, LEG, m.kneeBend), pose.foot2, c.far)
    }
    if (pose.hand2 != pose.hand) limb(pose.shoulder, pose.hand2, ARM, -1, c.far)
    limb(pose.hip, pose.foot, LEG, m.kneeBend, color(Part.LEG))
    foot(joint(pose.hip, pose.foot, LEG, m.kneeBend), pose.foot, color(Part.LEG), m.toes)
    segment(pose.shoulder, pose.hip, color(Part.TORSO), 10f)
    drawCircle(c.body, 6.5f, pose.head.o())
    val held = when (m.hold) {
        Hold.HAND -> pose.hand
        Hold.SHOULDER -> pose.shoulder + pt(-3, -2)
        Hold.HIP -> pose.hip + pt(1, -8)
        Hold.FOOT -> pose.foot
    }
    load(art.load, held, pose, c)
    // An arm in the working color would vanish against a torso in the same color.
    if (Part.ARM in m.works && Part.TORSO in m.works) {
        val elbow = joint(pose.shoulder, pose.hand, ARM, -1)
        segment(pose.shoulder, elbow, c.body, 8f)
        segment(elbow, pose.hand, c.body, 7f)
    }
    limb(pose.shoulder, pose.hand, ARM, -1, color(Part.ARM))
}

private fun DrawScope.load(load: Load, at: Pt, pose: Pose, c: FigureColors) {
    when (load) {
        Load.NONE -> Unit
        Load.BARBELL -> {
            drawCircle(c.gear.copy(alpha = 0.35f), 11f, at.o())
            drawCircle(c.gear, 11f, at.o(), style = Stroke(2f))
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
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        when {
            art.movement.still -> Frame("Hold this position", name, accent, Modifier.fillMaxWidth(0.6f)) { Figure(art, 0f, accent, it) }
            playing -> {
                val progress by rememberInfiniteTransition(label = "rep").animateFloat(
                    0f, 1f, infiniteRepeatable(tween(1_300, delayMillis = 250), RepeatMode.Reverse), label = "rep",
                )
                Frame("Full movement", name, accent, Modifier.fillMaxWidth(0.7f)) { Figure(art, progress, accent, it) }
            }
            else -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Frame("Start", name, accent, Modifier.weight(1f)) { Figure(art, 0f, accent, it) }
                Frame("Halfway", name, accent, Modifier.weight(1f)) { Figure(art, 1f, accent, it) }
            }
        }
        if (!art.movement.still) {
            FilledTonalButton({ playing = !playing }) { Text(if (playing) "Show positions" else "Play movement") }
        }
    }
}

@Composable
private fun Frame(
    caption: String, name: String, accent: Color, modifier: Modifier, content: @Composable (Modifier) -> Unit,
) = Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
    Box(
        Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(20.dp))
            .background(accent.copy(alpha = 0.12f))
            .semantics { contentDescription = "Diagram of $name: $caption" }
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
        if (art != null) Figure(art, if (art.movement == app.gymlog.data.Movement.DEADLIFT) 0f else 0.85f, accent, Modifier.size(size - 6.dp))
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
