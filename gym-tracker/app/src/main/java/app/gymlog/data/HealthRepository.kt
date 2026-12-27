package app.gymlog.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

data class HealthSection(val title: String, val html: String)

data class HealthTopic(
    val id: String,
    val title: String,
    val category: String,
    val url: String,
    val sections: List<HealthSection>,
)

/**
 * Preventive-health guidance for an age and sex, from the MyHealthfinder API
 * (U.S. Department of Health and Human Services). Free, no key.
 * Responses are cached for a week, and an older copy is used when offline.
 */
class HealthRepository(private val dir: File, private val fetch: (String) -> String = ::httpGet) {

    suspend fun topics(age: Int, sex: Sex, force: Boolean): List<HealthTopic> = withContext(Dispatchers.IO) {
        val cache = File(dir, "health-${sex.query}-$age.json")
        val fresh = System.currentTimeMillis() - cache.lastModified() < WEEK_MS
        if (cache.exists() && fresh && !force) {
            runCatching { parseHealthTopics(cache.readText()) }.onSuccess { return@withContext it }
        }
        try {
            val json = fetch("$ENDPOINT?age=$age&sex=${sex.query}")
            parseHealthTopics(json).also { cache.writeText(json) }
        } catch (e: Exception) {
            if (!cache.exists()) throw e
            parseHealthTopics(cache.readText())
        }
    }

    private companion object {
        const val ENDPOINT = "https://odphp.health.gov/myhealthfinder/api/v4/myhealthfinder.json"
        const val WEEK_MS = 7 * 24 * 60 * 60 * 1000L
    }
}

private fun httpGet(url: String): String {
    val connection = URL(url).openConnection() as HttpURLConnection
    connection.connectTimeout = 15_000
    connection.readTimeout = 20_000
    try {
        if (connection.responseCode != 200) throw IOException("health.gov returned ${connection.responseCode}")
        return connection.inputStream.bufferedReader().use { it.readText() }
    } finally {
        connection.disconnect()
    }
}

fun parseHealthTopics(json: String): List<HealthTopic> {
    val resources = JSONObject(json).getJSONObject("Result").getJSONObject("Resources")
        .getJSONObject("All").items("Resource")
    return resources.map { r ->
        HealthTopic(
            id = r.getString("Id"),
            title = r.text("MyHFTitle").ifEmpty { r.text("Title") },
            category = r.text("MyHFCategory"),
            url = r.text("AccessibleVersion"),
            sections = r.optJSONObject("Sections")?.items("section").orEmpty().map {
                HealthSection(it.text("Title"), it.text("Content"))
            },
        )
    }
}

/** optString would turn a JSON null into the text "null"; some sections have a null title. */
private fun JSONObject.text(key: String) = if (isNull(key)) "" else getString(key).trim()

/** The API is converted from XML, so tolerate a lone object where a list is expected. */
private fun JSONObject.items(key: String): List<JSONObject> = when (val value = opt(key)) {
    is JSONArray -> List(value.length()) { value.getJSONObject(it) }
    is JSONObject -> listOf(value)
    else -> emptyList()
}
