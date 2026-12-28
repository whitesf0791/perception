package app.gymlog.data

import android.content.Context
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToLong

enum class WeightUnit(val label: String, private val kg: Double) {
    KG("kg", 1.0), LB("lb", 0.45359237);

    fun toKg(value: Double) = value * kg

    fun format(weightKg: Double): String {
        val hundredths = (weightKg / kg * 100).roundToLong()
        return when {
            hundredths % 100 == 0L -> "${hundredths / 100}"
            hundredths % 10 == 0L -> "${hundredths / 100}.${abs(hundredths / 10 % 10)}"
            else -> String.format(Locale.ROOT, "%.2f", hundredths / 100.0)
        }
    }
}

/** Accepts "." or "," decimals; blank means zero; null when not a usable number. */
fun parseWeight(text: String): Double? =
    if (text.isBlank()) 0.0
    else text.replace(',', '.').toDoubleOrNull()?.takeIf { it.isFinite() && it in 0.0..9999.0 }

/** Sex assigned at birth. [query] is the word health.gov expects. */
enum class Sex(val label: String, val query: String, val people: String) {
    FEMALE("Female", "female", "women"), MALE("Male", "male", "men")
}

data class Profile(
    val name: String,
    val birthYear: Int?,
    val unit: WeightUnit,
    val heightCm: Double? = null,
    val weightKg: Double? = null,
    val experience: Experience = Experience.NEW,
    val sex: Sex? = null,
)

class ProfileStore(context: Context) {
    private val prefs = context.getSharedPreferences("profile", Context.MODE_PRIVATE)
    private val state = MutableStateFlow(
        Profile(
            name = prefs.getString("name", "").orEmpty(),
            birthYear = prefs.getInt("birthYear", 0).takeIf { it > 0 },
            unit = prefs.getString("unit", null)?.let(WeightUnit::valueOf)
                ?: if (Locale.getDefault().country == "US") WeightUnit.LB else WeightUnit.KG,
            heightCm = prefs.getFloat("heightCm", 0f).toDouble().takeIf { it > 0 },
            weightKg = prefs.getFloat("weightKg", 0f).toDouble().takeIf { it > 0 },
            experience = prefs.getString("experience", null)?.let(Experience::valueOf) ?: Experience.NEW,
            // Versions before 1.4 assumed male, so a profile saved by one keeps its behavior.
            sex = if (prefs.contains("sex")) prefs.getString("sex", "").orEmpty().ifEmpty { null }?.let(Sex::valueOf)
            else Sex.MALE.takeIf { prefs.contains("name") },
        ),
    )
    val profile = state.asStateFlow()

    private val setup = MutableStateFlow(prefs.contains("setup") || prefs.contains("name"))

    /** False only on a phone where the app has never been used. */
    val setupDone = setup.asStateFlow()

    fun finishSetup() {
        prefs.edit { putBoolean("setup", true) }
        setup.value = true
    }

    fun save(profile: Profile) {
        prefs.edit {
            putString("name", profile.name)
            putInt("birthYear", profile.birthYear ?: 0)
            putString("unit", profile.unit.name)
            putFloat("heightCm", profile.heightCm?.toFloat() ?: 0f)
            putFloat("weightKg", profile.weightKg?.toFloat() ?: 0f)
            putString("experience", profile.experience.name)
            putString("sex", profile.sex?.name.orEmpty())
        }
        state.value = profile
    }
}
