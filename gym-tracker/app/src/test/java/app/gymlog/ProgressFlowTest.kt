package app.gymlog

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeRight
import app.gymlog.data.Backup
import app.gymlog.data.BackupExercise
import app.gymlog.data.BackupSet
import app.gymlog.data.BackupWorkout
import app.gymlog.data.Measure
import app.gymlog.data.Profile
import app.gymlog.data.Sex
import app.gymlog.data.WeightUnit
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDate
import java.time.ZoneId

/** Charts over ten weeks of made-up workouts. */
@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xhdpi")
open class ProgressFlowTest {
    protected open val shots = "progress"
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private fun waitText(text: String) = rule.waitUntilAtLeastOneExists(hasText(text, substring = true), 15_000)

    private fun shot(name: String) {
        rule.waitForIdle()
        val file = File("build/$shots/$name.png").apply { parentFile!!.mkdirs() }
        rule.runOnUiThread {
            val view = rule.activity.window.decorView
            val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
            file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }

    private fun day(n: Int): BackupWorkout {
        val start = LocalDate.now().minusDays(70L - n * 3).atTime(9, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        val lb = WeightUnit.LB.toKg(95.0 + n / 3 * 5)
        fun of(id: String, name: String, muscle: String, measure: Measure, vararg sets: BackupSet) =
            BackupExercise(id, name, muscle, measure, sets.toList())
        return BackupWorkout(
            "Day ${n + 1}", start, start + 45 * 60_000L,
            listOf(
                of("Barbell_Bench_Press_-_Medium_Grip", "Barbell Bench Press - Medium Grip", "chest", Measure.REPS,
                    BackupSet(8 + n % 3, lb), BackupSet(8, lb), BackupSet(7, lb)),
                of("Barbell_Squat", "Barbell Squat", "quadriceps", Measure.REPS, BackupSet(8, lb * 1.4), BackupSet(8, lb * 1.4)),
                of("Plank", "Plank", "abdominals", Measure.SECONDS, BackupSet(30 + n, 0.0)),
            ).take(if (n % 4 == 0) 2 else 3),
        )
    }

    @Test fun `see progress by week and by exercise`() {
        val app = rule.activity.application as GymLogApp
        app.profiles.save(Profile("Sam", 1990, WeightUnit.LB, sex = Sex.MALE))
        app.profiles.finishSetup()
        waitText("Ready, Sam")
        rule.onNodeWithText("History").performClick()
        waitText("Finished workouts appear here.")
        runBlocking { app.gym.import(Backup(app.profiles.profile.value, emptyList(), emptyList(), emptyList(), List(24, ::day))) }
        waitText("Personal bests in")
        shot("history")
        rule.onNodeWithText("Day 24").performClick()
        waitText("Personal best: ")
        shot("log")
        rule.onNode(hasContentDescription("Back")).performClick()

        rule.onNodeWithText("Progress").performClick()
        waitText("eek: ")
        shot("weeks")
        rule.onAllNodes(hasContentDescription("Week of ", substring = true))[6].performClick()
        waitText("Last week: ")
        rule.onAllNodes(hasContentDescription("Week of ", substring = true))[5].performClick()
        waitText("Week of ")
        val list = rule.onNode(hasScrollToNodeAction())
        list.performScrollToNode(hasText("Barbell Bench Press - Medium Grip"))
        rule.onNodeWithText("Barbell Bench Press - Medium Grip").performClick()

        waitText("Heaviest set by workout, lb")
        waitText("130 lb × 10")
        shot("exercise")
        val chart = rule.onNode(hasContentDescription("Chart of 24 workouts", substring = true))
        chart.performTouchInput { click(Offset(width * 0.02f, centerY)) }
        rule.waitUntilAtLeastOneExists(hasText(": 95 lb × 8", substring = true), 5_000)
        chart.performTouchInput { swipeRight() }
        rule.waitUntilAtLeastOneExists(hasText(": 130 lb × ", substring = true), 5_000)
        rule.onNodeWithText("Estimated max").performClick()
        waitText("Estimated max by workout, lb")
        shot("exercise-max")
        rule.onNode(hasContentDescription("Back")).performClick()
        rule.onNodeWithText("Profile").performClick()
        waitText("About you")
        shot("profile")
    }
}

@Config(sdk = [35], qualifiers = "w360dp-h740dp-night-xhdpi")
class ProgressFlowSmallDarkTest : ProgressFlowTest() {
    override val shots = "progress-dark"
    init { org.robolectric.RuntimeEnvironment.setFontScale(1.5f) }
}
