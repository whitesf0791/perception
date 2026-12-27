package app.gymlog

import android.app.Application
import androidx.room.Room
import app.gymlog.data.GymDatabase
import app.gymlog.data.GymRepository
import app.gymlog.data.HealthRepository
import app.gymlog.data.ProfileStore

class GymLogApp : Application() {
    val gym by lazy {
        GymRepository(this, Room.databaseBuilder(this, GymDatabase::class.java, "gym.db").build())
    }
    val profiles by lazy { ProfileStore(this) }
    val health by lazy { HealthRepository(cacheDir) }
}
