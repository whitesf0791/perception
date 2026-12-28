package app.gymlog.data

import android.content.Context
import androidx.core.content.edit
import org.json.JSONArray
import org.json.JSONObject

/** Keeps the last built workout, so it is still there after Android closes the app. */
class PlanStore(context: Context) {
    private val prefs = context.getSharedPreferences("plan", Context.MODE_PRIVATE)

    fun load(): Plan? = prefs.getString("plan", null)?.let { text ->
        // An unreadable plan is only a lost suggestion; it must not stop the app from starting.
        runCatching { readPlan(text) }.getOrNull()
    }

    fun save(plan: Plan?) = prefs.edit { if (plan == null) remove("plan") else putString("plan", writePlan(plan)) }
}

private fun names(items: Iterable<Enum<*>>) = JSONArray().apply { items.forEach { put(it.name) } }
private fun JSONObject.strings(key: String) = getJSONArray(key).let { a -> List(a.length()) { a.getString(it) } }

fun writePlan(plan: Plan): String {
    val r = plan.request
    return JSONObject()
        .put("version", plan.version).put("used", plan.used).put("missing", names(plan.missing))
        .put(
            "request",
            JSONObject().put("heightCm", r.heightCm).put("weightKg", r.weightKg).putOpt("age", r.age)
                .put("experience", r.experience.name).put("goal", r.goal.name).put("groups", names(r.groups))
                .put("gear", names(r.gear)).put("minutes", r.minutes).put("unit", r.unit.name).put("sex", r.sex.name),
        )
        .put(
            "items",
            JSONArray().apply {
                plan.items.forEach {
                    put(
                        JSONObject().put("id", it.exerciseId).put("slot", it.slot.name).put("group", it.group.name)
                            .put("kind", it.kind.name).put("sets", it.sets).put("reps", it.reps)
                            .put("weightKg", it.weightKg).put("fromHistory", it.fromHistory),
                    )
                }
            },
        )
        .toString()
}

fun readPlan(text: String): Plan {
    val root = JSONObject(text)
    val r = root.getJSONObject("request")
    val items = root.getJSONArray("items")
    return Plan(
        request = PlanRequest(
            r.getDouble("heightCm"), r.getDouble("weightKg"), if (r.has("age")) r.getInt("age") else null,
            Experience.valueOf(r.getString("experience")), Goal.valueOf(r.getString("goal")),
            r.strings("groups").map(MuscleGroup::valueOf).toSet(), r.strings("gear").map(Gear::valueOf).toSet(),
            r.getInt("minutes"), WeightUnit.valueOf(r.getString("unit")), Sex.valueOf(r.getString("sex")),
        ),
        items = List(items.length()) { i ->
            items.getJSONObject(i).run {
                PlanItem(
                    getString("id"), Slot.valueOf(getString("slot")), MuscleGroup.valueOf(getString("group")),
                    LoadKind.valueOf(getString("kind")), getInt("sets"), getInt("reps"), getDouble("weightKg"),
                    getBoolean("fromHistory"),
                )
            }
        },
        missing = root.strings("missing").map(MuscleGroup::valueOf),
        version = root.getInt("version"), used = root.getBoolean("used"),
    )
}
