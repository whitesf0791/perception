package app.gymlog.data

/** [count] is reps, or seconds for held exercises. */
data class ProgramItem(val exerciseId: String, val sets: Int, val count: Int)

/** A ready-made routine. [colors] are the two ends of its card gradient, dark enough for white text. */
data class Program(
    val id: String,
    val name: String,
    val level: String,
    val minutes: Int,
    val about: String,
    val colors: Pair<Long, Long>,
    val items: List<ProgramItem>,
)

private infix fun String.x(plan: Pair<Int, Int>) = ProgramItem(this, plan.first, plan.second)

val programs = listOf(
    Program(
        "full-a", "Full Body A", "Beginner", 45,
        "Start here. Alternate with Full Body B, three days a week, with a rest day between.",
        0xFF1D4ED8 to 0xFF6D28D9,
        listOf(
            "Goblet_Squat" x (3 to 10), "Dumbbell_Bench_Press" x (3 to 10), "Wide-Grip_Lat_Pulldown" x (3 to 10),
            "Stiff-Legged_Dumbbell_Deadlift" x (3 to 10), "Plank" x (3 to 30),
        ),
    ),
    Program(
        "full-b", "Full Body B", "Beginner", 45,
        "The other half of the beginner plan. Same schedule, different exercises.",
        0xFF6D28D9 to 0xFFBE185D,
        listOf(
            "Leg_Press" x (3 to 12), "Standing_Dumbbell_Press" x (3 to 10), "Seated_Cable_Rows" x (3 to 10),
            "Butt_Lift_Bridge" x (3 to 12), "Crunches" x (3 to 15),
        ),
    ),
    Program(
        "bodyweight", "No Equipment", "Beginner", 25,
        "Everything here needs only floor space. Good for travel or a first week.",
        0xFF0F766E to 0xFF1D4ED8,
        listOf(
            "Bodyweight_Squat" x (3 to 15), "Pushups" x (3 to 10), "Bodyweight_Walking_Lunge" x (3 to 12),
            "Butt_Lift_Bridge" x (3 to 15), "Plank" x (3 to 30),
        ),
    ),
    Program(
        "dumbbells", "Dumbbells Only", "Beginner", 40,
        "A whole-body session with a pair of dumbbells and a bench.",
        0xFFB45309 to 0xFFBE123C,
        listOf(
            "Dumbbell_Lunges" x (3 to 10), "Dumbbell_Bench_Press" x (3 to 10), "One-Arm_Dumbbell_Row" x (3 to 10),
            "Standing_Dumbbell_Press" x (3 to 10), "Dumbbell_Bicep_Curl" x (2 to 12),
        ),
    ),
    Program(
        "push", "Push Day", "Intermediate", 55,
        "Chest, shoulders and triceps. Pair with Pull Day and Leg Day.",
        0xFFBE123C to 0xFF9D174D,
        listOf(
            "Barbell_Bench_Press_-_Medium_Grip" x (4 to 8), "Standing_Military_Press" x (3 to 8),
            "Incline_Dumbbell_Press" x (3 to 10), "Side_Lateral_Raise" x (3 to 15), "Triceps_Pushdown" x (3 to 12),
        ),
    ),
    Program(
        "pull", "Pull Day", "Intermediate", 55,
        "Back and biceps. Swap pull-ups for a lat pulldown if you can't do five yet.",
        0xFF1D4ED8 to 0xFF0E7490,
        listOf(
            "Pullups" x (3 to 6), "Bent_Over_Barbell_Row" x (4 to 8), "Seated_Cable_Rows" x (3 to 10),
            "Barbell_Curl" x (3 to 10), "Hammer_Curls" x (2 to 12),
        ),
    ),
    Program(
        "legs", "Leg Day", "Intermediate", 60,
        "Quads, hamstrings, glutes and calves. Rest two to three minutes between squat sets.",
        0xFF15803D to 0xFF0F766E,
        listOf(
            "Barbell_Squat" x (4 to 6), "Romanian_Deadlift" x (3 to 8), "Leg_Press" x (3 to 12),
            "Lying_Leg_Curls" x (3 to 12), "Standing_Dumbbell_Calf_Raise" x (3 to 15),
        ),
    ),
    Program(
        "core", "Core Finisher", "Any level", 12,
        "A short add-on after any session.",
        0xFF0E7490 to 0xFF15803D,
        listOf("Plank" x (3 to 40), "Crunches" x (3 to 15), "Hanging_Leg_Raise" x (3 to 8)),
    ),
)
