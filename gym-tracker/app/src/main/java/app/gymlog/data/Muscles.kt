package app.gymlog.data

/**
 * Body regions and the dataset's muscle names within each.
 * [light] and [dark] are the region's color in each theme; [back] picks the side that shows it best.
 */
enum class MuscleGroup(
    val label: String, val muscles: List<String>, val light: Long, val dark: Long, val back: Boolean = false,
) {
    CHEST("Chest", listOf("chest"), 0xFFD6293E, 0xFFFF7A85),
    BACK("Back", listOf("lats", "middle back", "lower back", "traps"), 0xFF2563EB, 0xFF82AAFF, back = true),
    SHOULDERS("Shoulders", listOf("shoulders"), 0xFFC2570C, 0xFFFFA45C),
    ARMS("Arms", listOf("biceps", "triceps", "forearms"), 0xFF7C3AED, 0xFFBC9BFF),
    CORE("Core", listOf("abdominals"), 0xFF0E7F8C, 0xFF4FD5E0),
    LEGS("Legs", listOf("quadriceps", "hamstrings", "glutes", "calves", "adductors", "abductors"), 0xFF15803D, 0xFF62D68A),
    NECK("Neck", listOf("neck"), 0xFFBE2F85, 0xFFFF8CCB),
}

val allMuscles = MuscleGroup.entries.flatMap { it.muscles }

fun groupOf(muscle: String) = MuscleGroup.entries.first { muscle in it.muscles }

/** Regions of the body map that show a muscle. The map has one region for lats and middle back. */
fun bodyRegions(muscle: String): List<String> = when (muscle) {
    "lats", "middle back" -> listOf("upper-back")
    "lower back" -> listOf("lower-back")
    "traps" -> listOf("trapezius")
    "shoulders" -> listOf("deltoids")
    "forearms" -> listOf("forearm")
    "abdominals" -> listOf("abs", "obliques")
    "hamstrings" -> listOf("hamstring")
    "glutes", "abductors" -> listOf("gluteal")
    else -> listOf(muscle)
}
