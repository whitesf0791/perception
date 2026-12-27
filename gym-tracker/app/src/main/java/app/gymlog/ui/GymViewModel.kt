package app.gymlog.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.gymlog.GymLogApp
import app.gymlog.data.GymRepository
import app.gymlog.data.HealthTopic
import app.gymlog.data.Plan
import app.gymlog.data.PlanItem
import app.gymlog.data.PlanRequest
import app.gymlog.data.Profile
import app.gymlog.data.generatePlan
import app.gymlog.data.swapItem
import kotlinx.coroutines.CancellationException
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

    private val _plan = MutableStateFlow<Plan?>(null)
    val plan = _plan.asStateFlow()

    fun generate(request: PlanRequest, version: Int = 0) =
        write { _plan.value = generatePlan(request, lastSessions(), version) }

    fun editPlan(change: (List<PlanItem>) -> List<PlanItem>) = _plan.update { it?.copy(items = change(it.items)) }

    /** [onNone] runs when no other exercise fits the same target and equipment. */
    fun swap(exerciseId: String, onNone: () -> Unit) = write {
        val plan = _plan.value ?: return@write
        val index = plan.items.indexOfFirst { it.exerciseId == exerciseId }
        if (index < 0) return@write
        val next = swapItem(plan, index, lastSessions())
        if (next == null) onNone()
        else _plan.value = plan.copy(items = plan.items.toMutableList().also { it[index] = next })
    }

    /** When the current rest ends, in wall-clock milliseconds, or null when not resting. */
    private val _restUntil = MutableStateFlow<Long?>(null)
    val restUntil = _restUntil.asStateFlow()

    fun rest(seconds: Int) { _restUntil.value = System.currentTimeMillis() + seconds * 1000L }
    fun extendRest(seconds: Int) = _restUntil.update { it?.plus(seconds * 1000L) }
    fun endRest() { _restUntil.value = null }

    init {
        write { seedExercises() }
    }

    /** Runs writes one at a time in call order, so fast typing can't land out of order. */
    fun write(block: suspend GymRepository.() -> Unit) {
        viewModelScope.launch { writes.withLock { repo.block() } }
    }

    fun saveProfile(profile: Profile) = container.profiles.save(profile)

    fun loadHealth(birthYear: Int, force: Boolean = false) {
        healthJob?.cancel()
        healthJob = viewModelScope.launch {
            _health.value = HealthState.Loading
            _health.value = try {
                HealthState.Ready(container.health.topics(LocalDate.now().year - birthYear, force))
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
