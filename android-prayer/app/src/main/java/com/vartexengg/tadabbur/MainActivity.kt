package com.vartexengg.tadabbur

import android.Manifest
import android.app.Activity
import android.app.AlarmManager
import android.app.AlertDialog
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableImmersiveNavigation()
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
            addJavascriptInterface(CardShareJavascriptBridge(this@MainActivity), "AndroidCardShare")
        }
        setContentView(webView)
        loadAppRoute(intent.getStringExtra("target_url"))
        showLastCrash()
    }

    private fun enableImmersiveNavigation() {
        // Keep the status bar visible but hide the bottom system navigation bar.
        // Android 15 enforces edge-to-edge for targetSdk 35; this lets the app use
        // the full bottom area instead of placing its fixed tab bar underneath it.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.navigationBars())
            systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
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

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (::webView.isInitialized) loadAppRoute(intent.getStringExtra("target_url"))
    }

    private fun loadAppRoute(targetUrl: String?) {
        val parsed = Uri.parse(targetUrl ?: "")
        val query = parsed.encodedQuery?.let { "?$it" } ?: ""
        val fragment = parsed.encodedFragment?.let { "#$it" } ?: ""
        webView.loadUrl("https://appassets.androidplatform.net/index.html$query$fragment")
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enableImmersiveNavigation()
    }

    override fun onResume() {
        super.onResume()
        enableImmersiveNavigation()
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

        // Names exposed here must match src/services/nativePrayerAudio.ts.
        @JavascriptInterface
        fun notificationPermissionStatus(): String = getNotificationPermissionStatus()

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
        fun showNotification(title: String, body: String, tag: String, targetUrl: String): Boolean {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return false
            }
            if (!NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()) return false

            val channelId = "daily_alerts"
            if (Build.VERSION.SDK_INT >= 26) {
                getSystemService(NotificationManager::class.java).createNotificationChannel(
                    NotificationChannel(channelId, "Daily and prayer alerts", NotificationManager.IMPORTANCE_DEFAULT)
                )
            }
            val openIntent = Intent(this@MainActivity, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra("target_url", targetUrl)
            }
            val contentIntent = PendingIntent.getActivity(
                this@MainActivity,
                tag.hashCode(),
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notification = NotificationCompat.Builder(this@MainActivity, channelId)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title)
                .setContentText(body)
                .setContentIntent(contentIntent)
                .setAutoCancel(true)
                .build()
            return try {
                NotificationManagerCompat.from(this@MainActivity).notify(tag.hashCode(), notification)
                true
            } catch (_: SecurityException) {
                false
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
                NativePrayerScheduler(this@MainActivity).testFajrSequence(candidates)
                "preparing"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface
        fun testAdhanOnly(): String {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return "notification_permission_required"
            }
            if (!NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()) {
                return "notifications_disabled"
            }
            return try {
                NativePrayerScheduler(this@MainActivity).testAdhanOnly()
                "preparing"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface fun syncSchedule(payload: String) {
            NativePrayerScheduler(this@MainActivity).sync(payload)
        }
        @JavascriptInterface fun cancelSchedule() {
            // Cancel future alarms and stop an in-progress Dua/Adhan immediately.
            NativePrayerScheduler(this@MainActivity).cancelAll()
            stopService(Intent(this@MainActivity, PrayerPlaybackService::class.java))
        }
    }
}
