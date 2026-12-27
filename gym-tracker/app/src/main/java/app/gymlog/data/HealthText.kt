package app.gymlog.data

enum class BlockKind { TITLE, HEADING, PARAGRAPH, BULLET }

/** One piece of layout. [html] holds only inline markup: links, bold and line breaks. */
data class TextBlock(val kind: BlockKind, val html: String)

/** [group] is "The Basics" or "Take Action", or empty for short topics. */
data class HealthCard(val group: String, val title: String, val blocks: List<TextBlock>)

private val picture = Regex("<drupal-entity.*?</drupal-entity>", RegexOption.DOT_MATCHES_ALL)
private val blockTag = Regex("<(/?)(p|ul|ol|li|div|h[1-6])\\b[^>]*>", RegexOption.IGNORE_CASE)
private val otherTag = Regex("</?(?!a\\b|strong\\b|b\\b|em\\b|i\\b|br\\b)[a-z][^>]*>", RegexOption.IGNORE_CASE)
private val anyTag = Regex("<[^>]*>")

private fun hasText(html: String) = anyTag.replace(html, "").replace("&nbsp;", " ").isNotBlank()

fun parseBlocks(html: String): List<TextBlock> {
    val source = picture.replace(html, "<p>(Picture: see this page on health.gov.)</p>")
    val blocks = mutableListOf<TextBlock>()
    var kind = BlockKind.PARAGRAPH
    var from = 0
    fun flush(until: Int) {
        val text = otherTag.replace(source.substring(from, until), "").trim()
        if (hasText(text)) blocks += TextBlock(kind, text)
    }
    for (tag in blockTag.findAll(source)) {
        flush(tag.range.first)
        from = tag.range.last + 1
        val name = tag.groupValues[2].lowercase()
        kind = when {
            tag.groupValues[1].isNotEmpty() -> BlockKind.PARAGRAPH
            name == "h1" || name == "h2" -> BlockKind.TITLE
            name.startsWith("h") -> BlockKind.HEADING
            name == "li" -> BlockKind.BULLET
            // A paragraph inside a list item is still that item's text.
            name == "p" && kind == BlockKind.BULLET -> BlockKind.BULLET
            else -> BlockKind.PARAGRAPH
        }
    }
    flush(source.length)
    return blocks
}

/** Splits a topic into cards. Sections sent without a title are divided at their own headings. */
fun healthCards(topic: HealthTopic): List<HealthCard> = topic.sections.flatMap { section ->
    val blocks = parseBlocks(section.html)
    if (section.title.isNotEmpty()) {
        val group = section.title.substringBefore(": ", "")
        return@flatMap listOf(HealthCard(group, section.title.removePrefix("$group: "), blocks))
    }
    val cards = mutableListOf(HealthCard("", "Overview", emptyList()))
    blocks.forEach { block ->
        if (block.kind == BlockKind.TITLE) {
            cards += HealthCard("", anyTag.replace(block.html, "").replace("&nbsp;", " ").trim(), emptyList())
        } else {
            cards[cards.lastIndex] = cards.last().let { it.copy(blocks = it.blocks + block) }
        }
    }
    cards.filter { it.blocks.isNotEmpty() }
}
