package app.gymlog

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher.Companion.keyIsDefined
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import app.gymlog.data.Profile
import app.gymlog.data.Routine
import app.gymlog.data.WeightUnit
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Separate from AppFlowTest because two app instances in one process stop receiving database updates. */
@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xhdpi")
open class BuilderFlowTest {
    protected open val shots = "screenshots"
    protected open val sex = "Male"
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private fun waitText(text: String) = rule.waitUntilAtLeastOneExists(hasText(text, substring = true), 15_000)
    private fun tap(text: String) = rule.onNodeWithText(text).performClick()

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

    @Test fun `build a workout from body measurements and follow it to the end`() {
        val app = rule.activity.application as GymLogApp
        app.profiles.save(Profile("Sam", 1990, WeightUnit.LB))
        app.profiles.finishSetup()
        waitText("Build me a workout")
        tap("Build me a workout")
        waitText("Still needed: height, weight")
        fun field(label: String) = rule.onNode(hasSetTextAction() and hasText(label))
        tap(sex)
        field("ft").performTextInput("5")
        field("in").performTextInput("11")
        field("lb").performTextInput("180")
        tap("Chest")
        tap("Arms")
        waitText("Build workout")
        shot("builder")
        rule.onNodeWithText("Build workout").performScrollTo().performClick()
        waitText("sets · about")
        rule.waitUntilAtLeastOneExists(hasText("Dumbbell Bench Press"), 15_000)
        shot("plan")

        tap("Save routine")
        waitText("Saved")
        val before = app.gym.let { runBlocking { it.dao.routines().first().single().items } }
        rule.onAllNodesWithText("Swap")[0].performClick()
        rule.waitUntilDoesNotExist(hasText("Dumbbell Bench Press"), 15_000)
        rule.onAllNodes(hasContentDescription("Add a set of", substring = true))[0].performClick()
        waitText("Save routine") // An edited workout can be saved again.
        // Leaving without starting it keeps it on the first screen.
        rule.onNode(hasContentDescription("Back")).performClick()
        rule.onNode(hasContentDescription("Back")).performClick()
        waitText("Not started yet: ")
        shot("unfinished")
        tap("Open")
        waitText("sets · about")
        tap("Start now")
        waitText("Warm up first")
        shot("follow")

        val planned = runBlocking { app.gym.dao.activeWorkout().first()!! }
        assertEquals(before.size, planned.items.size)
        assertEquals(before[0].item.sets + 1, planned.items[0].sets.size)
        val total = planned.items.sumOf { it.sets.size }

        // Quick repeated taps must all count, and the row above must follow.
        val set = planned.items[0].sets[0]
        repeat(3) { rule.onNode(hasContentDescription("Raise weight for", substring = true)).performClick() }
        repeat(2) { rule.onNode(hasContentDescription("Lower reps for", substring = true)).performClick() }
        val heavier = WeightUnit.LB.format(set.weightKg + WeightUnit.LB.toKg(15.0))
        waitText("$heavier lb")
        waitText("${set.reps - 2} reps")
        rule.waitUntilAtLeastOneExists(hasSetTextAction() and hasText(heavier), 5_000)
        val steps = planned.items.flatMap { item -> item.sets.indices.map { item to it + 1 } }
        steps.forEachIndexed { i, (item, number) ->
            waitText(": ${item.exercise.name}")
            waitText("Set $number of ${item.sets.size}")
            tap("Set done")
            if (i == 0) {
                waitText("Rest 1:")
                shot("resting")
            }
        }
        waitText("All sets done")
        tap("Finish")
        waitText("Build me a workout")
        assertEquals(total, runBlocking { app.gym.dao.history().first().single().doneSets })

        // Rotating the phone recreates the screen; it must keep receiving new data.
        rule.activityRule.scenario.recreate()
        waitText("Build me a workout")
        runBlocking { app.gym.dao.insertRoutine(Routine(name = "Added later")) }
        rule.waitUntil(15_000) {
            runCatching {
                rule.onNode(hasScrollToNodeAction() and keyIsDefined(SemanticsProperties.VerticalScrollAxisRange))
                    .performScrollToNode(hasText("Added later"))
            }.isSuccess
        }
    }
}

/** The same walk for a woman, on a small phone with text at 150%. */
@Config(sdk = [35], qualifiers = "w360dp-h740dp-xhdpi")
class BuilderFlowLargeTextTest : BuilderFlowTest() {
    override val shots = "large-text"
    override val sex = "Female"
    init { org.robolectric.RuntimeEnvironment.setFontScale(1.5f) }
}
