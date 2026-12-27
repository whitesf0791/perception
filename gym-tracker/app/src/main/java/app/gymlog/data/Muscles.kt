package app.gymlog.data

/** Body regions and the dataset's muscle names within each. */
enum class MuscleGroup(val label: String, val muscles: List<String>) {
    CHEST("Chest", listOf("chest")),
    BACK("Back", listOf("lats", "middle back", "lower back", "traps")),
    SHOULDERS("Shoulders", listOf("shoulders")),
    ARMS("Arms", listOf("biceps", "triceps", "forearms")),
    CORE("Core", listOf("abdominals")),
    LEGS("Legs", listOf("quadriceps", "hamstrings", "glutes", "calves", "adductors", "abductors")),
    NECK("Neck", listOf("neck")),
}

val allMuscles = MuscleGroup.entries.flatMap { it.muscles }
