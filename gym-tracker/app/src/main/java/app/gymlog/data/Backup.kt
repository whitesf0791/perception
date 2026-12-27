package app.gymlog.data

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Everything the user has entered, as saved to a backup file. A workout still in progress is left out. */
data class Backup(
    val profile: Profile,
    val favorites: List<String>,
    val customExercises: List<Exercise>,
    val routines: List<BackupRoutine>,
    val workouts: List<BackupWorkout>,
)

data class BackupRoutine(val name: String, val items: List<Target>)
data class BackupSet(val reps: Int, val weightKg: Double)
data class BackupExercise(
    val exerciseId: String, val name: String, val muscle: String, val measure: Measure, val sets: List<BackupSet>,
)
data class BackupWorkout(
    val name: String, val startedAt: Long, val finishedAt: Long, val exercises: List<BackupExercise>,
)

class BackupException(message: String) : Exception(message)

private const val VERSION = 1

private fun <T> array(items: List<T>, write: (T) -> Any) = JSONArray().apply { items.forEach { put(write(it)) } }

fun writeBackup(backup: Backup): String = JSONObject()
    .put("app", "gymlog").put("version", VERSION)
    .put(
        "profile",
        JSONObject().put("name", backup.profile.name).put("unit", backup.profile.unit.name)
            .put("experience", backup.profile.experience.name)
            .put("sex", backup.profile.sex?.name.orEmpty())
            .putOpt("birthYear", backup.profile.birthYear)
            .putOpt("heightCm", backup.profile.heightCm).putOpt("weightKg", backup.profile.weightKg),
    )
    .put("favorites", array(backup.favorites) { it })
    .put(
        "customExercises",
        array(backup.customExercises) {
            JSONObject().put("id", it.id).put("name", it.name).put("muscle", it.muscle)
                .put("equipment", it.equipment).put("measure", it.measure.name)
        },
    )
    .put(
        "routines",
        array(backup.routines) { routine ->
            JSONObject().put("name", routine.name).put(
                "exercises",
                array(routine.items) {
                    JSONObject().put("exerciseId", it.exerciseId).put("sets", it.sets)
                        .put("reps", it.reps).put("weightKg", it.weightKg)
                },
            )
        },
    )
    .put(
        "workouts",
        array(backup.workouts) { workout ->
            JSONObject().put("name", workout.name).put("startedAt", workout.startedAt)
                .put("finishedAt", workout.finishedAt).put(
                    "exercises",
                    array(workout.exercises) { e ->
                        JSONObject().put("exerciseId", e.exerciseId).put("name", e.name).put("muscle", e.muscle)
                            .put("measure", e.measure.name)
                            .put("sets", array(e.sets) { JSONObject().put("reps", it.reps).put("weightKg", it.weightKg) })
                    },
                )
        },
    )
    .toString(1)

/** Checks the whole file before anything is stored, so a damaged one changes nothing. */
fun readBackup(text: String): Backup {
    val root = try { JSONObject(text) } catch (_: JSONException) { throw BackupException("This isn't a Gym Log backup file.") }
    if (root.optString("app") != "gymlog") throw BackupException("This isn't a Gym Log backup file.")
    if (root.optInt("version") > VERSION) throw BackupException("This backup is from a newer version of Gym Log. Update the app first.")
    return try {
        val profile = root.getJSONObject("profile")
        Backup(
            profile = Profile(
                name = profile.getString("name"),
                birthYear = if (profile.has("birthYear")) profile.getInt("birthYear") else null,
                unit = WeightUnit.valueOf(profile.getString("unit")),
                heightCm = if (profile.has("heightCm")) profile.getDouble("heightCm") else null,
                weightKg = if (profile.has("weightKg")) profile.getDouble("weightKg") else null,
                experience = Experience.valueOf(profile.getString("experience")),
                // Files from before 1.4 have no entry, and that version assumed male.
                sex = if (profile.has("sex")) profile.getString("sex").ifEmpty { null }?.let(Sex::valueOf) else Sex.MALE,
            ),
            favorites = root.getJSONArray("favorites").let { a -> List(a.length()) { a.getString(it) } },
            customExercises = root.objects("customExercises").map {
                Exercise(
                    id = it.getString("id").also { id -> require(id.startsWith("custom-")) },
                    name = it.getString("name"), muscle = it.muscle(), secondaryMuscles = "",
                    equipment = it.getString("equipment"), level = "", category = "custom", instructions = "",
                    measure = Measure.valueOf(it.getString("measure")), custom = true,
                )
            },
            routines = root.objects("routines").map { routine ->
                BackupRoutine(
                    routine.getString("name"),
                    routine.objects("exercises").map {
                        Target(it.getString("exerciseId"), it.count("sets", 1..100), it.count("reps", 0..9999), it.weight())
                    },
                )
            },
            workouts = root.objects("workouts").map { workout ->
                BackupWorkout(
                    workout.getString("name"), workout.getLong("startedAt"), workout.getLong("finishedAt"),
                    workout.objects("exercises").map { e ->
                        BackupExercise(
                            e.getString("exerciseId"), e.getString("name"), e.muscle(), Measure.valueOf(e.getString("measure")),
                            e.objects("sets").map { BackupSet(it.count("reps", 1..9999), it.weight()) },
                        )
                    },
                )
            },
        )
    } catch (_: JSONException) {
        throw BackupException("This backup file is damaged.")
    } catch (_: IllegalArgumentException) {
        throw BackupException("This backup file is damaged.")
    }
}

private fun JSONObject.objects(key: String) = getJSONArray(key).let { a -> List(a.length()) { a.getJSONObject(it) } }
private fun JSONObject.count(key: String, range: IntRange) = getInt(key).also { require(it in range) }
private fun JSONObject.weight() = getDouble("weightKg").also { require(it.isFinite() && it >= 0) }
private fun JSONObject.muscle() = getString("muscle").also { require(it in allMuscles) }
