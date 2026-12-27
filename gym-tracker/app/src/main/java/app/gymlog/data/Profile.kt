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

data class Profile(val name: String, val birthYear: Int?, val unit: WeightUnit)

class ProfileStore(context: Context) {
    private val prefs = context.getSharedPreferences("profile", Context.MODE_PRIVATE)
    private val state = MutableStateFlow(
        Profile(
            name = prefs.getString("name", "").orEmpty(),
            birthYear = prefs.getInt("birthYear", 0).takeIf { it > 0 },
            unit = prefs.getString("unit", null)?.let(WeightUnit::valueOf)
                ?: if (Locale.getDefault().country == "US") WeightUnit.LB else WeightUnit.KG,
        ),
    )
    val profile = state.asStateFlow()

    fun save(profile: Profile) {
        prefs.edit {
            putString("name", profile.name)
            putInt("birthYear", profile.birthYear ?: 0)
            putString("unit", profile.unit.name)
        }
        state.value = profile
    }
}
