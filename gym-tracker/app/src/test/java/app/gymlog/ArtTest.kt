package app.gymlog

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.test.core.app.ApplicationProvider
import app.gymlog.data.ARM
import app.gymlog.data.LEG
import app.gymlog.data.Movement
import app.gymlog.data.Sex
import app.gymlog.data.Tempo
import app.gymlog.data.allMuscles
import app.gymlog.data.bodyRegions
import app.gymlog.data.illustrations
import app.gymlog.data.parseExercises
import app.gymlog.data.programs
import app.gymlog.data.pt
import app.gymlog.ui.Figure
import app.gymlog.ui.GymTheme
import app.gymlog.ui.loadBodyArt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], application = android.app.Application::class, qualifiers = "w900dp-h1300dp-xhdpi")
class ArtTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private val context get() = ApplicationProvider.getApplicationContext<Context>()
    private val exercises by lazy {
        parseExercises(context.assets.open("exercises.json").bufferedReader().readText()).associateBy { it.id }
    }

    @Test fun `diagrams belong to real exercises and every movement is used`() {
        assertEquals(emptySet<String>(), illustrations.keys - exercises.keys)
        assertEquals(Movement.entries.toSet(), illustrations.values.map { it.movement }.toSet())
    }

    @Test fun `every program exercise exists and has a diagram`() {
        val ids = programs.flatMap { p -> p.items.map { it.exerciseId } }.toSet()
        assertEquals(emptySet<String>(), ids - exercises.keys)
        assertEquals(emptySet<String>(), ids - illustrations.keys)
    }

    @Test fun `diagrams color in the main muscle of their exercise`() {
        val wrong = illustrations.filter { (id, art) -> art.movement.works.none { exercises.getValue(id).muscle in it.muscles } }
        assertEquals(emptyList<String>(), wrong.map { (id, art) -> "$id is ${exercises.getValue(id).muscle}, drawn ${art.movement.works}" })
    }

    @Test fun `animated reps lower slowly and loop without a jump`() {
        assertEquals(
            setOf(
                Movement.SQUAT, Movement.BODY_SQUAT, Movement.GOBLET_SQUAT, Movement.HINGE, Movement.LUNGE, Movement.LEG_PRESS,
                Movement.BENCH_PRESS, Movement.INCLINE_PRESS, Movement.PUSH_UP, Movement.DIP,
            ),
            Movement.entries.filter { it.lowersFirst }.toSet(),
        )
        for (m in Movement.entries.filterNot { it.still }) {
            val tempo = Tempo(m)
            val beats = (0..tempo.length step 10).map { tempo.at(it.toFloat()) }
            assertEquals(0f, beats.first().progress, 0.001f)
            assertEquals(0f, beats.last().progress, 0.001f)
            assertEquals(1f, beats.maxOf { it.progress }, 0.001f)
            assertTrue("$m", beats.zipWithNext().all { (a, b) -> kotlin.math.abs(a.progress - b.progress) < 0.02f })
            if (m != Movement.SWING) assertTrue("$m", beats.count { !it.effort } > beats.count { it.effort })
        }
    }

    @Test fun `hands and feet stay within reach throughout each movement`() {
        val bad = Movement.entries.flatMap { m ->
            (0..10).flatMap { step ->
                val p = when (step) { 0 -> m.start; 10 -> m.end; else -> m.at(step / 10f) }
                val shoulder = if (m.front) p.shoulder + pt(8, 0) else p.shoulder
                val hip = if (m.front) p.hip + pt(4, 0) else p.hip
                listOf(
                    "arm" to (p.hand - shoulder).length - 2 * ARM, "arm2" to (p.hand2 - shoulder).length - 2 * ARM,
                    "leg" to (p.foot - hip).length - 2 * LEG, "leg2" to (p.foot2 - hip).length - 2 * LEG,
                ).filter { it.second > 0.6f }.map { "$m@$step ${it.first} +${it.second}" }
            }
        }
        assertEquals(emptyList<String>(), bad)
    }

    @Test fun `every muscle appears on the body map`() {
        Sex.entries.forEach { sex ->
            val art = loadBodyArt(context, sex)
            val regions = art.front.keys + art.back.keys
            assertEquals(sex.name, emptyList<String>(), allMuscles.filter { m -> bodyRegions(m).none { it in regions } })
            (art.front.values + art.back.values).map { it.getBounds() }.forEach {
                assertTrue("$sex $it", it.left >= -1 && it.right <= 725 && it.top >= -1 && it.bottom <= 1449)
            }
        }
    }

    @Test fun `render all diagrams`() = renderAll("diagrams")

    @Test @Config(qualifiers = "+night") fun `render all diagrams in dark mode`() = renderAll("diagrams-dark")

    private fun renderAll(name: String) {
        val shown = Movement.entries.map { m -> illustrations.values.first { it.movement == m } }
        rule.setContent {
            GymTheme {
                Column(Modifier.background(MaterialTheme.colorScheme.surface)) {
                    shown.chunked(4).forEach { row ->
                        Row {
                            row.forEach { art ->
                                Column {
                                    Text(art.movement.name, fontSize = 10.sp)
                                    Row {
                                        Figure(art, 0f, MaterialTheme.colorScheme.primary, Modifier.size(110.dp), arrow = !art.movement.still)
                                        Figure(art, 1f, MaterialTheme.colorScheme.primary, Modifier.size(110.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        rule.waitForIdle()
        rule.runOnUiThread {
            val view = rule.activity.window.decorView
            val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
            val file = File("build/screenshots/$name.png").apply { parentFile!!.mkdirs() }
            file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
}
