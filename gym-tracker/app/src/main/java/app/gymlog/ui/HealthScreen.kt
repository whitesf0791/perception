package app.gymlog.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.fromHtml
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.gymlog.data.HealthTopic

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
                s is HealthState.Ready -> TopicList(s.topics) { openId = it.id }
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

@Composable
private fun TopicList(topics: List<HealthTopic>, onOpen: (HealthTopic) -> Unit) = LazyColumn(Modifier.fillMaxSize()) {
    topics.groupBy { it.category }.forEach { (category, group) ->
        item(key = "category-$category") {
            Text(
                category, Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 4.dp),
                style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary,
            )
        }
        items(group, key = { it.id }) {
            ListItem({ Text(it.title) }, Modifier.clickable { onOpen(it) })
        }
    }
    item { Source(Modifier.padding(16.dp)) }
}

@Composable
private fun TopicDetail(topic: HealthTopic, onBack: () -> Unit) {
    val uri = LocalUriHandler.current
    val links = TextLinkStyles(SpanStyle(color = MaterialTheme.colorScheme.primary))
    Scaffold(topBar = { GymTopBar(topic.title, onBack) }) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(topic.sections) { section ->
                if (section.title.isNotEmpty()) {
                    Text(section.title, Modifier.padding(bottom = 8.dp), style = MaterialTheme.typography.titleMedium)
                }
                Text(remember(section, links) { AnnotatedString.fromHtml(section.html, links) })
            }
            if (topic.url.startsWith("https://")) {
                item { TextButton({ uri.openUri(topic.url) }) { Text("Open on health.gov") } }
            }
            item { Source() }
        }
    }
}

@Composable
private fun Source(modifier: Modifier = Modifier) = Text(
    "Source: MyHealthfinder, U.S. Department of Health and Human Services. " +
        "General guidance, not a diagnosis or a substitute for your doctor.",
    modifier, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
)
