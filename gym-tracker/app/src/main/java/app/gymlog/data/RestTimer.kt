package app.gymlog.data

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.core.content.edit
import app.gymlog.GymLogApp
import app.gymlog.MainActivity
import app.gymlog.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The rest countdown. It is saved, and an alarm marks its end, so it still fires with the phone
 * locked or after Android has closed the app. While resting, a silent notification counts down.
 */
class RestTimer(private val context: Context) {
    private val prefs = context.getSharedPreferences("rest", Context.MODE_PRIVATE)
    private val alarms = context.getSystemService(AlarmManager::class.java)
    private val notifications = context.getSystemService(NotificationManager::class.java)
    private val state = MutableStateFlow(prefs.getLong("until", 0).takeIf { it > System.currentTimeMillis() })

    /** Wall-clock end of the current rest in milliseconds, or null. May briefly be in the past. */
    val until = state.asStateFlow()

    /** True while the app is on screen, where a vibration is enough. */
    var visible = false

    init {
        notifications.createNotificationChannels(
            listOf(
                NotificationChannel(RUNNING, "Rest countdown", NotificationManager.IMPORTANCE_LOW),
                NotificationChannel(FINISHED, "Rest finished", NotificationManager.IMPORTANCE_HIGH)
                    .apply { enableVibration(true) },
            ),
        )
    }

    /** @param next what to do when the rest ends, shown in the notification */
    fun start(seconds: Int, next: String) = schedule(System.currentTimeMillis() + seconds * 1000L, next)

    fun extend(seconds: Int) {
        val end = state.value?.takeIf { it > System.currentTimeMillis() } ?: return
        schedule(end + seconds * 1000L, prefs.getString("next", "").orEmpty())
    }

    fun cancel() {
        alarms.cancel(broadcast(ACTION_DONE))
        clear()
        notifications.cancel(ID)
    }

    /** Called by the alarm. */
    fun finish() {
        // An alarm already on its way when the rest was skipped or extended must not announce anything.
        val end = prefs.getLong("until", 0)
        if (end == 0L || end > System.currentTimeMillis() + 1_000) return
        val next = prefs.getString("next", "").orEmpty()
        clear()
        notifications.cancel(ID)
        if (visible) {
            context.getSystemService(Vibrator::class.java)
                ?.vibrate(VibrationEffect.createOneShot(400, VibrationEffect.DEFAULT_AMPLITUDE))
        } else {
            show(builder(FINISHED, "Rest over", next).setAutoCancel(true).setTimeoutAfter(10 * 60_000L))
        }
    }

    // Exact alarms are granted at install on every version except where a user has switched them off.
    @SuppressLint("MissingPermission")
    private fun schedule(end: Long, next: String) {
        prefs.edit { putLong("until", end).putString("next", next) }
        state.value = end
        val done = broadcast(ACTION_DONE)
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
            // The one alarm type that isn't delayed while the phone sleeps.
            alarms.setAlarmClock(AlarmManager.AlarmClockInfo(end, openApp()), done)
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, done)
        }
        show(
            builder(RUNNING, "Resting", next)
                .setOngoing(true).setOnlyAlertOnce(true)
                .setWhen(end).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
                .addAction(action("+30 s", ACTION_EXTEND)).addAction(action("Skip", ACTION_SKIP)),
        )
    }

    private fun clear() {
        prefs.edit { clear() }
        state.value = null
    }

    private fun builder(channel: String, title: String, text: String) = Notification.Builder(context, channel)
        .setSmallIcon(R.drawable.ic_notification).setContentTitle(title).setContentText(text)
        .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
        .setContentIntent(openApp())

    private fun show(builder: Notification.Builder) {
        if (canNotify(context)) notifications.notify(ID, builder.build())
    }

    private fun action(title: String, action: String) = Notification.Action.Builder(null, title, broadcast(action)).build()

    private fun broadcast(action: String) = PendingIntent.getBroadcast(
        context, 0, Intent(context, RestReceiver::class.java).setAction(action),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun openApp() = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE,
    )

    companion object {
        const val ACTION_DONE = "app.gymlog.REST_DONE"
        const val ACTION_EXTEND = "app.gymlog.REST_EXTEND"
        const val ACTION_SKIP = "app.gymlog.REST_SKIP"
        private const val RUNNING = "rest_running"
        private const val FINISHED = "rest_finished"
        private const val ID = 1

        fun canNotify(context: Context) = Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    }
}

class RestReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val timer = (context.applicationContext as GymLogApp).rest
        when (intent.action) {
            RestTimer.ACTION_DONE -> timer.finish()
            RestTimer.ACTION_EXTEND -> timer.extend(30)
            RestTimer.ACTION_SKIP -> timer.cancel()
        }
    }
}
