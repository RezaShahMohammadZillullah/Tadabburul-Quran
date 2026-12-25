package com.vartexengg.tadabbur

import android.Manifest
import android.app.Activity
import android.app.AlarmManager
import android.app.AlertDialog
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        applyImmersiveMode()
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, url: String) =
                    assetLoader.shouldInterceptRequest(Uri.parse(url))
            }
            addJavascriptInterface(PrayerAudioJavascriptBridge(), "AndroidPrayerAudio")
        }
        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/index.html")
        showLastCrash()
    }

    private fun showLastCrash() {
        val crash = AudioDiagnostics.takeLastCrash(this) ?: return
        AlertDialog.Builder(this)
            .setTitle("আগের বার অ্যাপ বন্ধ হয়ে গিয়েছিল")
            .setMessage(crash)
            .setPositiveButton("Copy") { _, _ ->
                getSystemService(ClipboardManager::class.java)
                    .setPrimaryClip(ClipData.newPlainText("Tadabbur crash", crash))
            }
            .setNegativeButton("Close", null)
            .show()
    }

    @Suppress("DEPRECATION")
    private fun applyImmersiveMode() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            )
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) applyImmersiveMode()
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveMode()
        if (::webView.isInitialized) webView.post {
            webView.evaluateJavascript("window.dispatchEvent(new Event('nativePrayerAudioResume'))", null)
        }
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    inner class PrayerAudioJavascriptBridge {
        @JavascriptInterface
        fun requestAudioPermissions(): String {
            val alarm = getSystemService(AlarmManager::class.java)
            val exactAllowed = Build.VERSION.SDK_INT < 31 || alarm.canScheduleExactAlarms()
            val notificationsAllowed = Build.VERSION.SDK_INT < 33 ||
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

            // Ask for one permission at a time; launching Settings and a runtime dialog together
            // can cause Android to lose one of the requests.
            if (!exactAllowed) {
                runOnUiThread {
                    startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                        data = Uri.parse("package:$packageName")
                    })
                }
                return "exact_alarm_permission_required"
            }
            if (!notificationsAllowed) {
                runOnUiThread {
                    ActivityCompat.requestPermissions(this@MainActivity,
                        arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4107)
                }
                return "notification_permission_required"
            }
            return "ready"
        }

        @JavascriptInterface
        fun getNotificationPermissionStatus(): String {
            val runtimeAllowed = Build.VERSION.SDK_INT < 33 ||
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            return if (runtimeAllowed && NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()) {
                "granted"
            } else if (!runtimeAllowed) {
                "default"
            } else {
                "denied"
            }
        }

        @JavascriptInterface
        fun requestNotificationPermission(): String {
            val runtimeAllowed = Build.VERSION.SDK_INT < 33 ||
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            if (runtimeAllowed) {
                return if (NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()) "ready" else "notifications_disabled"
            }
            runOnUiThread {
                ActivityCompat.requestPermissions(this@MainActivity,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4108)
            }
            return "notification_permission_required"
        }

        @JavascriptInterface
        fun sendTestNotification(): String {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return "notification_permission_required"
            }
            if (!NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()) {
                return "notifications_disabled"
            }
            val channelId = "waqt_audio"
            if (Build.VERSION.SDK_INT >= 26) {
                val manager = getSystemService(NotificationManager::class.java)
                manager.createNotificationChannel(NotificationChannel(
                    channelId, "Prayer audio", NotificationManager.IMPORTANCE_DEFAULT
                ))
            }
            val notification = NotificationCompat.Builder(this@MainActivity, channelId)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("তাদাব্বুরুল কুরআন")
                .setContentText("ওয়াক্ত অ্যালার্ট পরীক্ষা সফল হয়েছে।")
                .setAutoCancel(true)
                .build()
            return try {
                NotificationManagerCompat.from(this@MainActivity).notify(4110, notification)
                "sent"
            } catch (_: SecurityException) {
                "notification_permission_required"
            }
        }

        @JavascriptInterface
        fun testFajrSequence(candidates: String): String {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return "notification_permission_required"
            }
            if (!NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()) {
                return "notifications_disabled"
            }
            return try {
                runOnUiThread { NativePrayerScheduler(this@MainActivity).testSequence(candidates) }
                "preparing"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface fun syncSchedule(payload: String) { NativePrayerScheduler(this@MainActivity).sync(payload) }
        @JavascriptInterface fun cancelSchedule() { NativePrayerScheduler(this@MainActivity).cancelAll() }
    }
}
