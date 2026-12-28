package app.gymlog.ui

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.gymlog.GymLogApp
import app.gymlog.data.BackupException
import app.gymlog.data.GymRepository
import app.gymlog.data.HealthTopic
import app.gymlog.data.Plan
import app.gymlog.data.PlanItem
import app.gymlog.data.PlanRequest
import app.gymlog.data.Profile
import app.gymlog.data.SetEntry
import app.gymlog.data.Sex
import app.gymlog.data.WorkoutFull
import app.gymlog.data.generatePlan
import app.gymlog.data.readBackup
import app.gymlog.data.restSeconds
import app.gymlog.data.swapItem
import app.gymlog.data.writeBackup
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.time.LocalDate

sealed interface HealthState {
    data object Loading : HealthState
    data class Ready(val topics: List<HealthTopic>) : HealthState
    data class Failed(val message: String) : HealthState
}

class GymViewModel(app: Application) : AndroidViewModel(app) {
    private val container = app as GymLogApp
    private val repo = container.gym
    private val writes = Mutex()

    val dao = repo.dao
    val profile = container.profiles.profile
    val setupDone = container.profiles.setupDone
    fun finishSetup() = container.profiles.finishSetup()

    // Null means "not loaded yet", so screens don't flash an empty state.
    val exercises = dao.exercises().state()
    val routines = dao.routines().state()
    val history = dao.history().state()

    /** Wrapped so "loading" and "no active workout" stay distinct. */
    val active = kotlinx.coroutines.flow.flow {
        dao.activeWorkout().collect { emit(Loaded(it)) }
    }.state()

    private val _health = MutableStateFlow<HealthState>(HealthState.Loading)
    val health = _health.asStateFlow()
    private var healthJob: Job? = null

    private val _plan = MutableStateFlow(container.plans.load())
    val plan = _plan.asStateFlow()

    init { viewModelScope.launch { _plan.collect(container.plans::save) } }

    fun discardPlan() { _plan.value = null }
    fun planUsed() = _plan.update { it?.copy(used = true) }

    fun generate(request: PlanRequest, version: Int = 0) =
        write { _plan.value = generatePlan(request, lastSessions(), version) }

    fun editPlan(change: (List<PlanItem>) -> List<PlanItem>) = _plan.update { it?.copy(items = change(it.items), used = false) }

    /** [onNone] runs when no other exercise fits the same target and equipment. */
    fun swap(exerciseId: String, onNone: () -> Unit) = write {
        val plan = _plan.value ?: return@write
        val index = plan.items.indexOfFirst { it.exerciseId == exerciseId }
        if (index < 0) return@write
        val next = swapItem(plan, index, lastSessions())
        if (next == null) onNone()
        else _plan.value = plan.copy(items = plan.items.toMutableList().also { it[index] = next }, used = false)
    }

    val rest = container.rest

    /** Ticks off a set and starts the rest before the next one, if there is one. */
    fun completeSet(workout: WorkoutFull, set: SetEntry) {
        write { dao.setDone(set.id, true) }
        val measure = workout.items.first { it.exercise.id == set.workoutExerciseId }.exercise.measure
        val next = nextSet(workout, after = set)
        if (next == null) rest.cancel()
        else rest.start(restSeconds(set.reps, measure), "Next: ${next.describe(profile.value.unit)}")
    }

    /** The finished workout being edited. */
    private val _draft = MutableStateFlow<WorkoutDraft?>(null)
    val draft = _draft.asStateFlow()

    fun startDraft(workout: WorkoutFull) { _draft.value = workout.toDraft() }
    fun editDraft(change: (WorkoutDraft) -> WorkoutDraft) = _draft.update { it?.let(change)?.copy(changed = true) }
    fun saveDraft() {
        val draft = _draft.value ?: return
        write { rewriteWorkout(draft.workoutId, draft.name.trim(), draft.rows()) }
    }

    /** Result of the last export or import, for the Profile tab. */
    private val _backupMessage = MutableStateFlow<String?>(null)
    val backupMessage = _backupMessage.asStateFlow()
    fun clearBackupMessage() { _backupMessage.value = null }

    fun exportTo(uri: Uri) = backup("Couldn't save the backup.") {
        val text = writeBackup(export(profile.value))
        withContext(Dispatchers.IO) {
            // "wt" clears an existing file first; otherwise a longer old backup would leave a tail behind.
            checkNotNull(container.contentResolver.openOutputStream(uri, "wt")).use { it.write(text.toByteArray()) }
        }
        "Backup saved."
    }

    fun importFrom(uri: Uri) = backup("Couldn't read that file.") {
        val backup = withContext(Dispatchers.IO) {
            readBackup(checkNotNull(container.contentResolver.openInputStream(uri)).use { it.readBytes().decodeToString() })
        }
        val (workouts, routines) = import(backup)
        val mine = profile.value
        saveProfile(
            if (mine.name.isBlank() && mine.birthYear == null && mine.heightCm == null && mine.weightKg == null) {
                backup.profile.copy(sex = mine.sex ?: backup.profile.sex)
            }
            else mine.copy(
                name = mine.name.ifBlank { backup.profile.name }, birthYear = mine.birthYear ?: backup.profile.birthYear,
                heightCm = mine.heightCm ?: backup.profile.heightCm, weightKg = mine.weightKg ?: backup.profile.weightKg,
                sex = mine.sex ?: backup.profile.sex,
            ),
        )
        if (workouts + routines == 0) "Nothing new in that backup." else "Added workouts: $workouts, routines: $routines."
    }

    private fun backup(failure: String, block: suspend GymRepository.() -> String) = write {
        _backupMessage.value = try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: BackupException) {
            e.message
        } catch (_: Exception) {
            failure
        }
    }

    init {
        write { seedExercises() }
    }

    /** Runs writes one at a time in call order, so fast typing can't land out of order. */
    fun write(block: suspend GymRepository.() -> Unit) {
        viewModelScope.launch { writes.withLock { repo.block() } }
    }

    fun saveProfile(profile: Profile) = container.profiles.save(profile)

    fun loadHealth(birthYear: Int, sex: Sex, force: Boolean = false) {
        healthJob?.cancel()
        healthJob = viewModelScope.launch {
            _health.value = HealthState.Loading
            _health.value = try {
                HealthState.Ready(container.health.topics(LocalDate.now().year - birthYear, sex, force))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                HealthState.Failed(e.message ?: e.javaClass.simpleName)
            }
        }
    }

    private fun <T> Flow<T>.state() = stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)
}

data class Loaded<T>(val value: T)
