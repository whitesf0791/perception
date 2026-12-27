package app.gymlog

import app.gymlog.data.BlockKind
import app.gymlog.data.TextBlock
import app.gymlog.data.healthCards
import app.gymlog.data.parseBlocks
import app.gymlog.data.parseHealthTopics
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class HealthTextTest {
    private fun words(html: String) = html.replace(Regex("<drupal-entity.*?</drupal-entity>", RegexOption.DOT_MATCHES_ALL), "")
        .replace(Regex("<[^>]*>"), " ").replace("&nbsp;", " ").filterNot(Char::isWhitespace)

    @Test fun `markup becomes headings, paragraphs and bullets`() = assertEquals(
        listOf(
            TextBlock(BlockKind.HEADING, "When?"),
            TextBlock(BlockKind.PARAGRAPH, "Every <strong>year</strong>."),
            TextBlock(BlockKind.BULLET, "<a href=\"https://x.gov\">One</a>"),
            TextBlock(BlockKind.BULLET, "Two"),
            TextBlock(BlockKind.PARAGRAPH, "loose text"),
        ),
        parseBlocks("<h4><span>When?</span></h4><p>Every <strong>year</strong>.</p><p>&nbsp;</p><ul>\n<li data-x=\"1\"><a href=\"https://x.gov\">One</a></li><li><p>Two</p></li></ul> loose text"),
    )

    /** Set HEALTH_SAMPLES to a folder of saved API responses to check those too. */
    @Test fun `no wording is lost`() {
        val samples = System.getenv("HEALTH_SAMPLES")?.let { File(it).listFiles()!!.map(File::readText) }.orEmpty()
        val topics = (samples + javaClass.getResource("/myhealthfinder.json")!!.readText()).flatMap(::parseHealthTopics)
        println("checked ${topics.size} topics")
        topics.forEach { topic ->
            val cards = healthCards(topic)
            assertTrue(topic.title, cards.isNotEmpty() && cards.all { it.blocks.isNotEmpty() && it.title.isNotEmpty() })
            topic.sections.forEach { section ->
                val shown = parseBlocks(section.html).filterNot { it.html.startsWith("(Picture:") }.joinToString(" ") { it.html }
                assertEquals(topic.title, words(section.html), words(shown))
            }
            val untitled = topic.sections.filter { it.title.isEmpty() }
            if (untitled.size == topic.sections.size) assertTrue(topic.title, cards.size > 1)
        }
    }
}
