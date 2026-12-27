package app.gymlog

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import app.gymlog.ui.GymLogUi

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { GymLogUi() }
    }

    override fun onStart() {
        super.onStart()
        (application as GymLogApp).rest.visible = true
    }

    override fun onStop() {
        (application as GymLogApp).rest.visible = false
        super.onStop()
    }
}
