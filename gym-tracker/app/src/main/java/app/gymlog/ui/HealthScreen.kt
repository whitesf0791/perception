package app.gymlog.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.fromHtml
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.BlockKind
import app.gymlog.data.HealthCard
import app.gymlog.data.HealthTopic
import app.gymlog.data.TextBlock
import app.gymlog.data.healthCards
import java.time.LocalDate

@Composable
fun HealthScreen(vm: GymViewModel, onSettings: () -> Unit) {
    val profile by vm.profile.collectAsStateWithLifecycle()
    val state by vm.health.collectAsStateWithLifecycle()
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    val birthYear = profile.birthYear
    LaunchedEffect(birthYear) { if (birthYear != null) vm.loadHealth(birthYear) }

    val open = (state as? HealthState.Ready)?.topics?.find { it.id == openId }
    if (open != null && birthYear != null) {
        BackHandler { openId = null }
        TopicDetail(open) { openId = null }
        return
    }

    Scaffold(
        topBar = {
            GymTopBar("Men's health") {
                if (birthYear != null) {
                    IconButton({ vm.loadHealth(birthYear, force = true) }) { Icon(Icons.Default.Refresh, "Refresh") }
                }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
            val s = state
            when {
                birthYear == null -> Prompt("Set your birth year to see guidance for your age.", "Open settings", onSettings)
                s is HealthState.Loading -> CircularProgressIndicator()
                s is HealthState.Failed -> Prompt("Could not load guidance.\n${s.message}", "Try again") {
                    vm.loadHealth(birthYear, force = true)
                }
                s is HealthState.Ready -> TopicList(s.topics, LocalDate.now().year - birthYear) { openId = it.id }
            }
        }
    }
}

@Composable
private fun Prompt(text: String, action: String, onClick: () -> Unit) = Column(
    Modifier.padding(32.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(16.dp),
) {
    Text(text, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
    Button(onClick) { Text(action) }
}

/** How a category from the source is presented. Unknown ones keep their own name. */
private class Category(val title: String, val light: Long, val dark: Long)

private fun categoryOf(name: String) = when (name) {
    "Screenings/visits/vaccines" -> Category("Checkups and vaccines", 0xFF0E7F8C, 0xFF4FD5E0)
    "Concerned about" -> Category("If you're concerned about", 0xFF7C3AED, 0xFFBC9BFF)
    "At risk for" -> Category("If you're at risk for", 0xFFC2570C, 0xFFFFA45C)
    "Sexual health, male" -> Category("Sexual health", 0xFFBE2F85, 0xFFFF8CCB)
    else -> Category(name.ifEmpty { "More" }, 0xFF2563EB, 0xFF82AAFF)
}

private val Category.color @Composable get() = Color(if (isSystemInDarkTheme()) dark else light)

@Composable
private fun TopicList(topics: List<HealthTopic>, age: Int, onOpen: (HealthTopic) -> Unit) = LazyColumn(
    Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
) {
    item {
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF0F766E), Color(0xFF1D4ED8)))).padding(20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("Staying healthy at $age", style = MaterialTheme.typography.headlineSmall, color = Color.White)
                Text("${topics.size} topics recommended for men your age", color = Color.White)
            }
            Icon(healthIcon("heart"), null, Modifier.size(48.dp), tint = Color.White)
        }
    }
    topics.groupBy { it.category }.forEach { (name, group) ->
        val category = categoryOf(name)
        item(key = "category-$name") {
            Text(
                category.title, Modifier.padding(top = 14.dp),
                style = MaterialTheme.typography.titleMedium, color = category.color,
            )
        }
        items(group, key = { it.id }) { TopicCard(it, category.color) { onOpen(it) } }
    }
    item { Source(Modifier.padding(top = 8.dp)) }
}

@Composable
private fun TopicCard(topic: HealthTopic, color: Color, onClick: () -> Unit) {
    val teaser = remember(topic) {
        healthCards(topic).firstOrNull()?.blocks?.firstOrNull { it.kind == BlockKind.PARAGRAPH }
            ?.let { inline(it.html, null).text }.orEmpty()
    }
    Card(onClick, Modifier.fillMaxWidth()) {
        Row(
            Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            IconTile(topic.title, color)
            Column(Modifier.weight(1f)) {
                Text(topic.title, style = MaterialTheme.typography.titleMedium)
                if (teaser.isNotEmpty()) {
                    Text(
                        teaser, maxLines = 2, overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.outline)
        }
    }
}

@Composable
private fun IconTile(title: String, color: Color) = Box(
    Modifier.size(52.dp).clip(RoundedCornerShape(16.dp)).background(color.copy(alpha = 0.16f)),
    contentAlignment = Alignment.Center,
) { Icon(healthIcon(title), null, Modifier.size(28.dp), tint = color) }

@Composable
private fun TopicDetail(topic: HealthTopic, onBack: () -> Unit) {
    val uri = LocalUriHandler.current
    val category = categoryOf(topic.category)
    val color = category.color
    val cards = remember(topic) { healthCards(topic) }
    var expanded by rememberSaveable(topic.id) { mutableStateOf(setOf(0)) }

    Scaffold(topBar = { GymTopBar("Men's health", onBack) }) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(color.copy(alpha = 0.14f)).padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    IconTile(topic.title, color)
                    Column {
                        Text(category.title, style = MaterialTheme.typography.labelLarge, color = color)
                        Text(topic.title, style = MaterialTheme.typography.headlineSmall)
                    }
                }
            }
            cards.forEachIndexed { i, card ->
                if (card.group.isNotEmpty() && card.group != cards.getOrNull(i - 1)?.group) {
                    item(key = "group-$i") {
                        Text(card.group, Modifier.padding(top = 14.dp), style = MaterialTheme.typography.titleMedium, color = color)
                    }
                }
                item(key = "card-$i") {
                    SectionCard(card, color, i in expanded) { expanded = if (i in expanded) expanded - i else expanded + i }
                }
            }
            if (topic.url.startsWith("https://")) {
                item { OutlinedButton({ uri.openUri(topic.url) }, Modifier.fillMaxWidth()) { Text("Open on health.gov") } }
            }
            item { Source() }
        }
    }
}

@Composable
private fun SectionCard(card: HealthCard, color: Color, open: Boolean, onToggle: () -> Unit) = Card(Modifier.fillMaxWidth()) {
    Row(
        Modifier.fillMaxWidth().clickable(onClickLabel = if (open) "Collapse" else "Expand", onClick = onToggle).padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(card.title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        Icon(if (open) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown, null, tint = color)
    }
    if (open) {
        Column(
            Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) { card.blocks.forEach { Block(it, color) } }
    }
}

@Composable
private fun Block(block: TextBlock, color: Color) {
    val text = remember(block, color) {
        inline(block.html, TextLinkStyles(SpanStyle(color = color, textDecoration = TextDecoration.Underline)))
    }
    val body = MaterialTheme.typography.bodyLarge.copy(lineHeight = 25.sp)
    when (block.kind) {
        BlockKind.TITLE, BlockKind.HEADING ->
            Text(text, Modifier.padding(top = 8.dp), style = MaterialTheme.typography.titleSmall.copy(fontSize = 16.sp), color = color)
        BlockKind.PARAGRAPH -> Text(text, style = body)
        BlockKind.BULLET -> Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(Modifier.padding(start = 4.dp, top = 9.dp).size(7.dp).clip(CircleShape).background(color))
            Text(text, Modifier.weight(1f), style = body)
        }
    }
}

/** Parses inline markup and drops the blank edges the source leaves around text. */
private fun inline(html: String, links: TextLinkStyles?): AnnotatedString {
    val text = AnnotatedString.fromHtml(html, links)
    val start = text.indexOfFirst { !it.isWhitespace() }.coerceAtLeast(0)
    val end = text.indexOfLast { !it.isWhitespace() } + 1
    return if (end <= start) AnnotatedString("") else text.subSequence(start, end)
}

@Composable
private fun Source(modifier: Modifier = Modifier) = Text(
    "Source: MyHealthfinder, U.S. Department of Health and Human Services. " +
        "General guidance, not a diagnosis or a substitute for your doctor.",
    modifier, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
)
