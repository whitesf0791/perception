package app.gymlog

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import app.gymlog.data.Sex
import app.gymlog.data.Target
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

@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xhdpi")
class SetupFlowTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private fun waitText(text: String) = rule.waitUntilAtLeastOneExists(hasText(text, substring = true), 15_000)

    private fun shot(name: String) {
        rule.waitForIdle()
        val file = File("build/screenshots/$name.png").apply { parentFile!!.mkdirs() }
        rule.runOnUiThread {
            val view = rule.activity.window.decorView
            val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
            file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }

    @Test fun `a new user sets up once and can reorder a routine`() {
        val app = rule.activity.application as GymLogApp
        waitText("Welcome to Gym Log")
        shot("setup")
        rule.onNodeWithText("Metric (kg, cm)").performClick()
        rule.onNode(hasSetTextAction() and hasText("Name")).performTextInput("Ana")
        rule.onNode(hasSetTextAction() and hasText("Birth year")).performTextInput("1995")
        rule.onNodeWithText("Female").performScrollTo().performClick()
        rule.onNode(hasSetTextAction() and hasText("cm")).performScrollTo().performTextInput("168")
        rule.onNode(hasSetTextAction() and hasText("kg")).performTextInput("62")
        rule.onNodeWithText("Get started").performScrollTo().performClick()
        waitText("Ready, Ana")
        val saved = app.profiles.profile.value
        assertEquals(listOf(1995, WeightUnit.KG, 168.0, 62.0, Sex.FEMALE), saved.run { listOf(birthYear, unit, heightCm, weightKg, sex) })
        rule.onNode(isHeading() and hasText("Ready-made")).assertExists()

        rule.activityRule.scenario.recreate()
        waitText("Ready, Ana")
        rule.onNode(hasText("Welcome to Gym Log")).assertDoesNotExist()

        rule.waitUntil(15_000) { runBlocking { app.gym.dao.getExercise("Plank") } != null }
        runBlocking { app.gym.saveTargets("Mine", listOf(Target("Plank", 3, 30, 0.0), Target("Barbell_Squat", 3, 8, 40.0))) }
        rule.waitUntil(15_000) { rule.onAllNodes(hasText("Edit")).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("Edit").performClick()
        waitText("Change order")
        shot("routine-steppers")
        rule.onNodeWithText("Change order").performClick()
        waitText("Save")
        rule.onNode(hasContentDescription("Move Barbell Squat up")).performClick()
        rule.onNodeWithText("Save").performClick()
        rule.waitUntil(5_000) {
            runBlocking { app.gym.dao.routines().first().single().items.first().item.exerciseId } == "Barbell_Squat"
        }
    }
}
