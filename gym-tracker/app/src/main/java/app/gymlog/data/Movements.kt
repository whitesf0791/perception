package app.gymlog.data

import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

/*
 * Exercise diagrams. A figure is posed on a 100-unit canvas (y points down, floor at 92) by
 * placing its hip, hands and feet; elbows and knees are solved so limbs keep their length.
 */

data class Pt(val x: Float, val y: Float) {
    operator fun plus(o: Pt) = Pt(x + o.x, y + o.y)
    operator fun minus(o: Pt) = Pt(x - o.x, y - o.y)
    operator fun times(k: Float) = Pt(x * k, y * k)
    val length get() = hypot(x, y)
}

fun pt(x: Number, y: Number) = Pt(x.toFloat(), y.toFloat())
fun lerp(a: Pt, b: Pt, t: Float) = a + (b - a) * t

const val TORSO = 26f
const val ARM = 13f
const val LEG = 20f

/** Middle joint of a two-bone limb. [bend] picks which side of the root-target line it falls on. */
fun joint(root: Pt, target: Pt, bone: Float, bend: Int): Pt {
    val d = target - root
    val length = max(d.length, 0.01f)
    val height = sqrt(max(bone * bone - length * length / 4, 0f))
    return lerp(root, target, 0.5f) + Pt(d.y, -d.x) * (bend * height / length)
}

/**
 * [lean] is the torso angle in degrees: 0 upright, 90 face-down to the right, -90 on the back.
 * [hand2] and [foot2] place the far limb when it differs from the near one.
 */
data class Pose(
    val hip: Pt, val lean: Float, val hand: Pt, val foot: Pt,
    val hand2: Pt = hand, val foot2: Pt = foot,
) {
    private val up get() = Math.toRadians(lean.toDouble()).let { Pt(sin(it).toFloat(), -cos(it).toFloat()) }
    val shoulder get() = hip + up * TORSO

    /** The neck bends rather than pushing the head below the shoulders when the hips are higher. */
    val head get() = shoulder + if (lean < -90) Pt(-10f, 0f) else up * 10f

    fun towards(o: Pose, t: Float) = Pose(
        lerp(hip, o.hip, t), lean + (o.lean - lean) * t, lerp(hand, o.hand, t),
        lerp(foot, o.foot, t), lerp(hand2, o.hand2, t), lerp(foot2, o.foot2, t),
    )
}

enum class Load { NONE, BARBELL, DUMBBELL, KETTLEBELL, HANDLE, SLED, ROLLER }
enum class Hold { HAND, SHOULDER, HIP, FOOT }

/** An area of the figure that can be colored in, with the muscles it stands for. */
enum class Zone(vararg val muscles: String) {
    CHEST("chest"), SHOULDERS("shoulders"), BACK("lats", "middle back", "traps"), LOWER_BACK("lower back"),
    ABS("abdominals"), GLUTES("glutes"), QUADS("quadriceps"), HAMSTRINGS("hamstrings"), CALVES("calves"),
    BICEPS("biceps"), TRICEPS("triceps"),
}

/** A piece of equipment that doesn't move. */
data class Bar(val from: Pt, val to: Pt)

private fun bar(x1: Number, y1: Number, x2: Number, y2: Number) = Bar(pt(x1, y1), pt(x2, y2))
private fun bench(left: Int, right: Int, top: Int) =
    listOf(bar(left, top, right, top), bar(left + 6, top, left + 6, 91), bar(right - 6, top, right - 6, 91))

/**
 * @param works the main muscles, drawn in the accent color
 * @param steps short cues for someone who has never done it
 * @param avoid the most common mistake
 * @param toes fixed point the toes stay on while the heel moves
 */
enum class Movement(
    val start: Pose,
    val end: Pose,
    val works: Set<Zone>,
    val steps: List<String>,
    val avoid: String,
    val front: Boolean = false,
    val hold: Hold = Hold.HAND,
    val props: List<Bar> = emptyList(),
    val cable: Pt? = null,
    val kneeBend: Int = 1,
    val floor: Boolean = true,
    val toes: Pt? = null,
) {
    SQUAT(
        Pose(pt(50, 48.2), 5f, pt(56, 27), pt(50, 88)), Pose(pt(36, 69), 38f, pt(56, 53), pt(50, 88)),
        setOf(Zone.QUADS, Zone.GLUTES),
        listOf("Rest the bar on your upper back. Feet shoulder-width apart.", "Sit down and back until your thighs are about level.", "Push the floor away to stand up."),
        "Letting your knees cave inward or your heels lift.", hold = Hold.SHOULDER,
    ),
    BODY_SQUAT(
        Pose(pt(50, 48.2), 3f, pt(74, 32), pt(50, 88)), Pose(pt(36, 69), 35f, pt(75, 52), pt(50, 88)),
        setOf(Zone.QUADS, Zone.GLUTES),
        listOf("Stand with feet shoulder-width apart, arms out for balance.", "Sit down and back as if onto a chair.", "Push through your whole foot to stand up."),
        "Letting your knees cave inward or your heels lift.",
    ),
    GOBLET_SQUAT(
        Pose(pt(50, 48.2), 2f, pt(59, 33), pt(50, 88)), Pose(pt(36, 69), 26f, pt(57, 56), pt(50, 88)),
        setOf(Zone.QUADS, Zone.GLUTES),
        listOf("Hold one weight against your chest.", "Sit down between your knees with your chest up.", "Push the floor away to stand up."),
        "Letting the weight pull your chest forward.",
    ),
    DEADLIFT(
        Pose(pt(35, 65), 60f, pt(55, 77.5), pt(48, 88)), Pose(pt(48, 48.2), 0f, pt(51, 48.5), pt(48, 88)),
        setOf(Zone.LOWER_BACK, Zone.GLUTES, Zone.HAMSTRINGS),
        listOf("Stand with the bar over mid-foot. Bend and grip it with straight arms.", "Brace your belly and flatten your back.", "Push the floor away and stand tall, keeping the bar close."),
        "Rounding your lower back or jerking the bar.",
    ),
    HINGE(
        Pose(pt(48, 48.2), 0f, pt(51, 48.5), pt(48, 88)), Pose(pt(37, 52), 72f, pt(57, 68), pt(48, 88)),
        setOf(Zone.HAMSTRINGS, Zone.GLUTES),
        listOf("Stand tall holding the weight, knees slightly bent.", "Push your hips back and slide the weight down your thighs.", "Stop when you feel a stretch behind your legs, then drive your hips forward."),
        "Turning it into a squat. Your knees barely move.",
    ),
    SWING(
        Pose(pt(36, 55), 62f, pt(43, 61), pt(48, 88)), Pose(pt(48, 48.2), 0f, pt(73, 27), pt(48, 88)),
        setOf(Zone.HAMSTRINGS, Zone.GLUTES),
        listOf("Hinge at the hips and swing the weight back between your legs.", "Snap your hips forward to stand tall.", "Let the weight float to chest height, then guide it back."),
        "Lifting with your arms. The hips do the work.",
    ),
    LUNGE(
        Pose(pt(48, 48.2), 0f, pt(49, 48.5), pt(52, 88), foot2 = pt(45, 88)),
        Pose(pt(48, 66), 0f, pt(49, 65.5), pt(66, 88), foot2 = pt(26, 87)),
        setOf(Zone.QUADS, Zone.GLUTES),
        listOf("Stand tall with your arms at your sides.", "Take a long step and lower until your back knee nearly touches the floor.", "Push through the front foot to come back up."),
        "Stepping too short, which pushes the front knee far past the toes.",
    ),
    LEG_PRESS(
        Pose(pt(34, 74), -45f, pt(31, 71), pt(64, 50)), Pose(pt(34, 74), -45f, pt(31, 71), pt(52, 60)),
        setOf(Zone.QUADS, Zone.GLUTES),
        listOf("Sit with your back and hips flat on the pad, feet shoulder-width.", "Release the safety and lower the platform toward you.", "Press back up, stopping just before your knees lock."),
        "Going so deep that your hips roll off the pad.",
        hold = Hold.FOOT, props = listOf(bar(36, 82, 11, 57), bar(30, 82, 44, 82), bar(36, 82, 36, 91), bar(20, 68, 20, 91)),
    ),
    LEG_EXTENSION(
        Pose(pt(38, 60), -10f, pt(43, 58), pt(58, 79)), Pose(pt(38, 60), -10f, pt(43, 58), pt(77, 57)),
        setOf(Zone.QUADS),
        listOf("Sit with your knees at the edge of the seat and the pad on your shins.", "Straighten your legs until they are level.", "Lower slowly for two to three seconds."),
        "Swinging the weight up with momentum.",
        hold = Hold.FOOT, props = listOf(bar(30, 67, 56, 67), bar(28, 66, 22, 32), bar(40, 67, 40, 91)),
    ),
    LEG_CURL(
        Pose(pt(52, 58), -90f, pt(24, 76), pt(91, 58)), Pose(pt(52, 58), -90f, pt(24, 76), pt(74, 39)),
        setOf(Zone.HAMSTRINGS),
        listOf("Lie face down with the pad just above your heels.", "Curl your heels toward your backside.", "Lower slowly until your legs are almost straight."),
        "Lifting your hips off the bench.",
        hold = Hold.FOOT, props = bench(18, 72, 65), kneeBend = -1,
    ),
    CALF_RAISE(
        Pose(pt(50, 48.2), 0f, pt(52, 48.5), pt(50, 88)), Pose(pt(50, 41.2), 0f, pt(52, 41), pt(50, 81)),
        setOf(Zone.CALVES),
        listOf("Stand tall with your weight on the balls of your feet.", "Rise as high as you can and pause for a second.", "Lower slowly until you feel a stretch."),
        "Bouncing. Pause at the top of every rep.", toes = pt(57, 90),
    ),
    HIP_THRUST(
        Pose(pt(44, 80), -50f, pt(44, 76), pt(68, 88)), Pose(pt(48, 62), -92f, pt(45, 58), pt(68, 88)),
        setOf(Zone.GLUTES, Zone.HAMSTRINGS),
        listOf("Sit with your upper back against a bench and the bar over your hips.", "Drive through your heels until your body is level from shoulders to knees.", "Squeeze your glutes, then lower."),
        "Arching your lower back at the top. Keep your ribs down.",
        hold = Hold.HIP, props = listOf(bar(10, 70, 24, 70), bar(12, 70, 12, 91), bar(22, 70, 22, 91)),
    ),
    GLUTE_BRIDGE(
        Pose(pt(50, 86), -90f, pt(48, 88), pt(72, 88)), Pose(pt(49, 72), -120f, pt(50, 88), pt(72, 88)),
        setOf(Zone.GLUTES, Zone.HAMSTRINGS),
        listOf("Lie on your back with your knees bent and feet flat.", "Push through your heels and lift your hips.", "Squeeze your glutes for a second, then lower."),
        "Pushing with your lower back instead of your glutes.",
    ),
    BENCH_PRESS(
        Pose(pt(62, 62), -90f, pt(37, 37), pt(80, 88)), Pose(pt(62, 62), -90f, pt(43, 56), pt(80, 88)),
        setOf(Zone.CHEST, Zone.TRICEPS),
        listOf("Lie down with your feet flat and shoulder blades pinched together.", "Lower the weight to mid-chest with control.", "Press it back up over your shoulders."),
        "Flaring your elbows straight out. Keep them about 45° from your sides.",
        props = bench(18, 68, 69),
    ),
    INCLINE_PRESS(
        Pose(pt(60, 70), -50f, pt(41, 28), pt(80, 88)), Pose(pt(60, 70), -50f, pt(47, 46), pt(80, 88)),
        setOf(Zone.CHEST, Zone.SHOULDERS),
        listOf("Set the bench to about 30–45° and plant your feet.", "Lower the weight to your upper chest.", "Press straight up over your shoulders."),
        "Setting the bench too steep, which turns it into a shoulder press.",
        props = listOf(bar(54, 77, 70, 77), bar(54, 76, 28, 54), bar(62, 77, 62, 91), bar(38, 63, 38, 91)),
    ),
    PUSH_UP(
        Pose(pt(48, 73), 70f, pt(73, 88), pt(11, 86)), Pose(pt(49, 81), 84f, pt(73, 88), pt(11, 86)),
        setOf(Zone.CHEST, Zone.TRICEPS),
        listOf("Hands slightly wider than your shoulders, body in one straight line.", "Lower until your chest is just above the floor.", "Push the floor away. Too hard? Do it from your knees."),
        "Letting your hips sag.",
    ),
    DIP(
        Pose(pt(46, 45), 9f, pt(51, 44), pt(38, 79)), Pose(pt(50, 58), 20f, pt(51, 44), pt(38, 89)),
        setOf(Zone.CHEST, Zone.TRICEPS),
        listOf("Support yourself on the bars with straight arms.", "Lower until your upper arms are about level.", "Press back up. Use the assisted machine until you can do 5."),
        "Dropping too deep and straining your shoulders.",
        props = listOf(bar(42, 46, 72, 46), bar(68, 46, 68, 91)),
    ),
    OVERHEAD_PRESS(
        Pose(pt(50, 48.2), 0f, pt(64, 22), pt(57, 88)), Pose(pt(50, 48.2), 0f, pt(62, -1), pt(57, 88)),
        setOf(Zone.SHOULDERS, Zone.TRICEPS),
        listOf("Hold the weight at shoulder height and brace your belly.", "Press straight overhead until your arms are straight.", "Lower back to your shoulders with control."),
        "Leaning back to push the weight up.", front = true,
    ),
    LATERAL_RAISE(
        Pose(pt(50, 48.2), 0f, pt(63, 48), pt(57, 88)), Pose(pt(50, 48.2), 0f, pt(83, 25), pt(57, 88)),
        setOf(Zone.SHOULDERS),
        listOf("Stand with light weights at your sides, elbows slightly bent.", "Raise your arms out to shoulder height.", "Lower slowly for two to three seconds."),
        "Going too heavy and swinging.", front = true,
    ),
    BENT_ROW(
        Pose(pt(37, 52), 70f, pt(59, 68), pt(48, 88)), Pose(pt(37, 52), 70f, pt(51, 57), pt(48, 88)),
        setOf(Zone.BACK, Zone.BICEPS),
        listOf("Hinge forward with a flat back, arms hanging.", "Pull the weight to your lower ribs, elbows going back.", "Lower until your arms are straight."),
        "Standing up a little more with every rep.",
    ),
    ONE_ARM_ROW(
        Pose(pt(38, 50), 74f, pt(60, 67), pt(44, 88), hand2 = pt(67, 67)),
        Pose(pt(38, 50), 74f, pt(52, 54), pt(44, 88), hand2 = pt(67, 67)),
        setOf(Zone.BACK, Zone.BICEPS),
        listOf("Support one hand on a bench with your back flat.", "Pull the weight toward your hip, not your armpit.", "Lower until your arm is straight. Do both sides."),
        "Twisting your torso to lift more.", props = bench(58, 98, 72),
    ),
    CABLE_ROW(
        Pose(pt(34, 72), 0f, pt(59, 50), pt(72, 78)), Pose(pt(34, 72), -4f, pt(43, 57), pt(72, 78)),
        setOf(Zone.BACK, Zone.BICEPS),
        listOf("Sit tall with your knees slightly bent.", "Pull the handle to your belly and squeeze your shoulder blades.", "Reach forward slowly without rounding your back."),
        "Rocking your body back and forth.",
        props = listOf(bar(20, 79, 50, 79), bar(35, 79, 35, 91), bar(77, 64, 77, 88)), cable = pt(98, 57),
    ),
    PULLDOWN(
        Pose(pt(44, 66), -6f, pt(47, 15), pt(64, 88)), Pose(pt(44, 66), -12f, pt(49, 42), pt(64, 88)),
        setOf(Zone.BACK, Zone.BICEPS),
        listOf("Sit with your thighs under the pad and grip the bar wide.", "Pull the bar to your upper chest, elbows down.", "Let it rise slowly until your arms are straight."),
        "Pulling the bar behind your neck.",
        props = listOf(bar(34, 73, 54, 73), bar(44, 73, 44, 91)), cable = pt(49, -7),
    ),
    PULL_UP(
        Pose(pt(48, 55), 0f, pt(51, 4), pt(40, 90)), Pose(pt(46, 38), -4f, pt(51, 4), pt(37, 71)),
        setOf(Zone.BACK, Zone.BICEPS),
        listOf("Hang from the bar with straight arms.", "Pull your elbows down until your chin clears the bar.", "Lower all the way. Use a band or assisted machine to start."),
        "Kicking or swinging to get up.",
        props = listOf(bar(44, 4, 58, 4)), floor = false,
    ),
    CURL(
        Pose(pt(48, 48.2), 0f, pt(52, 48), pt(48, 88)), Pose(pt(48, 48.2), 0f, pt(58, 27), pt(48, 88)),
        setOf(Zone.BICEPS),
        listOf("Stand tall with your elbows pinned to your sides.", "Curl the weight toward your shoulders.", "Lower slowly until your arms are straight."),
        "Swinging your body or letting your elbows drift forward.",
    ),
    PUSHDOWN(
        Pose(pt(46, 48.2), 8f, pt(60, 32), pt(46, 88)), Pose(pt(46, 48.2), 8f, pt(53, 48.5), pt(46, 88)),
        setOf(Zone.TRICEPS),
        listOf("Face the cable with your elbows pinned to your sides.", "Push down until your arms are straight.", "Let it rise slowly to about chest height."),
        "Leaning your body weight onto the handle.", cable = pt(66, -7),
    ),
    OVERHEAD_EXTENSION(
        Pose(pt(50, 48.2), 0f, pt(38, 14), pt(50, 88)), Pose(pt(50, 48.2), 0f, pt(50, -2), pt(50, 88)),
        setOf(Zone.TRICEPS),
        listOf("Hold the weight behind your head with elbows pointing up.", "Straighten your arms overhead.", "Lower behind your head with control."),
        "Letting your elbows flare wide or arching your back.",
    ),
    CRUNCH(
        Pose(pt(56, 85), -90f, pt(25, 79), pt(78, 88)), Pose(pt(56, 85), -58f, pt(29, 63), pt(78, 88)),
        setOf(Zone.ABS),
        listOf("Lie on your back, knees bent, fingertips by your ears.", "Curl your shoulders off the floor toward your knees.", "Lower slowly."),
        "Pulling on your neck.",
    ),
    PLANK(
        Pose(pt(52, 76), 80f, pt(91, 88), pt(14, 86)), Pose(pt(52, 76), 80f, pt(91, 88), pt(14, 86)),
        setOf(Zone.ABS),
        listOf("Rest on your forearms and toes, elbows under your shoulders.", "Make one straight line from head to heels.", "Squeeze your belly and glutes and keep breathing."),
        "Letting your hips sag or pike up.",
    ),
    SUPERMAN(
        Pose(pt(43, 86), 90f, pt(94, 88), pt(4, 88)), Pose(pt(43, 87), 74f, pt(92, 70), pt(5, 77)),
        setOf(Zone.LOWER_BACK, Zone.GLUTES),
        listOf("Lie face down with your arms stretched out in front.", "Lift your arms, chest and legs a little off the floor.", "Hold for a second, then lower."),
        "Cranking your neck up. Look at the floor.",
    ),
    LEG_RAISE(
        Pose(pt(50, 52), 0f, pt(50, 1), pt(48, 90)), Pose(pt(50, 52), 0f, pt(50, 1), pt(87.5, 40)),
        setOf(Zone.ABS),
        listOf("Hang from a bar with straight arms.", "Raise your legs in front of you. Bent knees are easier.", "Lower slowly without swinging."),
        "Using momentum instead of your abs.",
        props = listOf(bar(42, 1, 58, 1)), floor = false,
    ),
    ;

    val still get() = start == end

    /** The point that carries the load: the weight, or the body itself when nothing else moves. */
    fun loadPoint(pose: Pose): Pt = when {
        hold == Hold.SHOULDER -> pose.shoulder
        hold == Hold.HIP -> pose.hip
        hold == Hold.FOOT -> pose.foot
        this == LEG_RAISE -> pose.foot
        this == PUSH_UP || this == CRUNCH -> pose.shoulder
        this == GLUTE_BRIDGE || this == BODY_SQUAT || (start.hand - end.hand).length < 1 -> pose.hip
        else -> pose.hand
    }

    /** Whether the rep starts with the easier half. Cables pull the weight up whichever way the hand goes. */
    val lowersFirst get() = cable == null && loadPoint(end).y > loadPoint(start).y

    /** What to call each half of the rep. */
    val effort get() = when { this == PUSHDOWN -> "Push"; cable != null -> "Pull"; else -> "Up" }
    val release get() = if (cable != null) "Return" else "Down"

    /** Blending two straight-arm poses can overstretch the arm between them, so pull the hand back in. */
    fun at(t: Float): Pose {
        val pose = start.towards(end, t)
        val reach = pose.hand - pose.shoulder
        if (front || reach.length <= 2 * ARM) return pose
        val hand = pose.shoulder + reach * (2 * ARM / reach.length)
        return pose.copy(hand = hand, hand2 = if (pose.hand2 == pose.hand) hand else pose.hand2)
    }
}

/** One moment of an animated rep: how far along it is, and which half it's in. */
data class Beat(val progress: Float, val effort: Boolean, val seconds: Int)

/** The weight comes down over two seconds and goes up in one, as the instructions ask. A swing is quick both ways. */
class Tempo(private val movement: Movement) {
    private val effort = 1_000
    private val release = if (movement == Movement.SWING) 1_000 else 2_000
    private val out = if (movement.lowersFirst) release else effort
    private val back = if (movement.lowersFirst) effort else release
    val length = out + back + 2 * PAUSE

    fun at(millis: Float): Beat {
        val outward = millis < out + PAUSE
        val part = if (outward) millis / out else (millis - out - PAUSE) / back
        val t = part.coerceIn(0f, 1f).let { it * it * (3 - 2 * it) }
        val isEffort = outward != movement.lowersFirst
        return Beat(if (outward) t else 1 - t, isEffort, (if (isEffort) effort else release) / 1_000)
    }

    private companion object { const val PAUSE = 400 }
}
