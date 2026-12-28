package app.gymlog

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import app.gymlog.data.Profile
import app.gymlog.data.Routine
import app.gymlog.data.Sex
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

/** Drives the real app through its main flow. Screenshots land in build/screenshots. */
@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xhdpi")
class AppFlowTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private fun waitText(text: String) = rule.waitUntilAtLeastOneExists(hasText(text, substring = true), 15_000)
    private fun tap(text: String) = rule.onNodeWithText(text).performClick()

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

    @Test fun `build a routine, log it, and review it`() {
        val app = rule.activity.application as GymLogApp
        app.profiles.save(Profile("Sam", 1990, WeightUnit.LB, sex = Sex.MALE))
        app.profiles.finishSetup()
        val json = javaClass.getResource("/myhealthfinder.json")!!.readText()
        listOf("male", "female").forEach {
            File(app.cacheDir, "health-$it-${java.time.LocalDate.now().year - 1990}.json").writeText(json)
        }

        waitText("Ready, Sam")
        // Not typed into the dialog: at phone size Robolectric never goes idle with a text
        // field in any dialog, stock ones included. NameDialogTest covers the typing.
        runBlocking { app.gym.dao.insertRoutine(Routine(name = "Push day")) }
        waitText("Ready-made")
        rule.waitUntilAtLeastOneExists(hasText("Full Body A"), 15_000)
        shot("home")
        tap("Full Body A")
        waitText("Goblet Squat")
        shot("program")
        tap("Save and customize")
        waitText("Now in My routines")
        rule.onNodeWithContentDescription("Back").performClick()
        waitText("Push day")
        rule.onNode(hasScrollToNodeAction() and hasAnyDescendant(hasText("Start empty workout")))
            .performScrollToNode(hasText("Push day"))
        rule.onAllNodesWithText("Edit")[0].performClick()
        tap("Add exercise")
        waitText("Search")
        tap("Chest")
        rule.onNode(hasSetTextAction()).performTextInput("bench press medium")
        waitText("Barbell Bench Press - Medium Grip")
        shot("exercises")
        tap("Barbell Bench Press - Medium Grip")
        waitText("Sets")
        rule.onNode(hasSetTextAction() and hasText("lb")).performTextInput("132.5")
        rule.onNode(hasSetTextAction() and hasText("Reps")).performTextReplacement("8")
        rule.onNodeWithContentDescription("Add a set of", substring = true).performClick()
        waitText("4")
        rule.onNodeWithContentDescription("Raise weight for", substring = true).performClick()
        rule.onNode(hasSetTextAction() and hasText("137.5")).assertExists()
        rule.onNodeWithContentDescription("Lower weight for", substring = true).performClick()
        rule.onNode(hasSetTextAction() and hasText("132.5")).assertExists()
        shot("routine")
        rule.onNodeWithContentDescription("Back").performClick()

        waitText("4 × Barbell Bench Press")
        shot("home-routines")
        rule.onAllNodesWithText("Start")[0].performClick()
        waitText("Finish")
        rule.onNodeWithContentDescription("Set 1 done").performClick()
        waitText("1 of 4 sets done")
        rule.onNodeWithContentDescription("Set 2 done").performClick()
        waitText("2 of 4 sets done")
        rule.onNodeWithContentDescription("Remove set 4").performClick()
        waitText("2 of 3 sets done")
        waitText("Set 4 removed")
        shot("workout")
        tap("Undo")
        waitText("2 of 4 sets done")
        tap("Finish")
        waitText("not be saved: 2")
        rule.onAllNodesWithText("Finish")[1].performClick()
        waitText("Ready, Sam")

        tap("History")
        waitText("2120 lb total")
        tap("Push day")
        waitText("132.5 lb × 8")
        shot("log")
        rule.onNodeWithContentDescription("Edit workout").performClick()
        waitText("Sets with 0 reps")
        rule.onAllNodes(hasSetTextAction() and hasText("Reps"))[0].performTextReplacement("10")
        rule.onNodeWithContentDescription("Remove set 2").performClick()
        shot("edit")
        tap("Save")
        waitText("132.5 lb × 10")
        assertEquals(1, runBlocking { app.gym.dao.history().first().single().doneSets })
        rule.onNodeWithContentDescription("Back").performClick()

        tap("Exercises")
        waitText("Search")
        waitText("Legs")
        shot("browse")
        tap("Chest")
        waitText("Chest (")
        shot("chest")
        tap("Barbell Bench Press - Medium Grip")
        waitText("Common mistake")
        shot("exercise")
        tap("Play movement")
        waitText("seconds")
        shot("playing")
        rule.onNodeWithContentDescription("Full movement", substring = true).assertExists()
        tap("Show positions")
        waitText("Halfway")
        rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Personal bests"))
        shot("exercise-history")
        rule.onNodeWithContentDescription("Back").performClick()
        tap("Legs")
        waitText("Quadriceps (")

        tap("Health")
        waitText("Blood pressure screening")
        shot("health")
        tap("Blood pressure screening")
        waitText("Nearly half of all adults")
        shot("health-topic")
        val page = rule.onNode(hasScrollToNodeAction())
        page.performScrollToNode(hasText("How Blood Pressure Is Measured"))
        tap("How Blood Pressure Is Measured")
        page.performScrollToNode(hasText("What do blood pressure numbers mean?"))
        shot("health-section")

        rule.onNodeWithContentDescription("Back").performClick()
        tap("Workout")
        tap("Profile")
        waitText("Birth year")
        rule.onNode(hasSetTextAction() and hasText("Name")).performTextReplacement("Alex")
        rule.onNodeWithText("Metric (kg, cm)").performScrollTo().performClick()
        shot("profile")
        tap("Workout")
        waitText("Ready, Alex")
        // A change made elsewhere must replace the text this tab remembered.
        app.profiles.save(app.profiles.profile.value.copy(name = "Kim", weightKg = 70.0, heightCm = 172.0))
        tap("Profile")
        rule.waitUntilAtLeastOneExists(hasSetTextAction() and hasText("Kim"), 5_000)
        rule.onNode(hasSetTextAction() and hasText("70")).assertExists()
        rule.onNode(hasSetTextAction() and hasText("172")).assertExists()
        app.profiles.save(app.profiles.profile.value.copy(name = "Alex", weightKg = null, heightCm = null))
        tap("Workout")
        waitText("Ready, Alex")
        assertEquals(Profile("Alex", 1990, WeightUnit.KG, sex = Sex.MALE), app.profiles.profile.value)

        tap("Profile")
        rule.onNodeWithText("Female").performScrollTo().performClick()
        shot("profile-female")
        tap("Workout")
        waitText("Strong Start")
        shot("home-female")
        tap("Exercises")
        rule.onNode(hasSetTextAction()).assertExists()
        shot("browse-female")
        tap("Health")
        waitText("recommended for women your age")
        shot("health-female")
    }
}
