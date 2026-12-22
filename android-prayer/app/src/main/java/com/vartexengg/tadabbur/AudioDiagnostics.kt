package com.vartexengg.tadabbur

import android.app.Application
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.Toast

/** Records audio failures and crashes on the device, so they can be read without adb. */
object AudioDiagnostics {
    private const val TAG = "TadabburAudio"
    private const val PREFS = "waqt_diagnostics"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Logs the failure, keeps the latest one, and tells the user. Safe to call from any thread. */
    fun report(context: Context, message: String, error: Throwable? = null) {
        Log.e(TAG, message, error)
        val detail = error?.let { "${it.javaClass.simpleName}: ${it.message}" }
        val text = if (detail == null) message else "$message ($detail)"
        prefs(context).edit().putString("last_error", text).apply()
        val app = context.applicationContext
        Handler(Looper.getMainLooper()).post { Toast.makeText(app, text, Toast.LENGTH_LONG).show() }
    }

    fun installCrashRecorder(context: Context) {
        val app = context.applicationContext
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            try {
                // commit(), not apply(): the process is about to die.
                prefs(app).edit().putString("last_crash", Log.getStackTraceString(error).take(4000)).commit()
            } catch (_: Throwable) { /* never hide the original crash */ }
            previous?.uncaughtException(thread, error)
        }
    }

    /** Returns the last recorded crash once. */
    fun takeLastCrash(context: Context): String? {
        val crash = prefs(context).getString("last_crash", null) ?: return null
        prefs(context).edit().remove("last_crash").apply()
        return crash
    }
}

class TadabburApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        AudioDiagnostics.installCrashRecorder(this)
    }
}
