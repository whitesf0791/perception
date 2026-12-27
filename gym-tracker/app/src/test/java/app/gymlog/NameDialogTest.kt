package app.gymlog

import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import app.gymlog.ui.NameDialog
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class NameDialogTest {
    @get:Rule val rule = createComposeRule()

    @Test fun `saves a trimmed name and refuses a blank one`() {
        val saved = mutableListOf<String>()
        rule.setContent { NameDialog("New routine", onDismiss = {}) { saved += it } }
        rule.onNodeWithText("Save").assertIsNotEnabled()
        rule.onNode(hasSetTextAction()).performTextInput(" Push day ")
        rule.onNodeWithText("Save").performClick()
        assertEquals(listOf("Push day"), saved)
    }
}
