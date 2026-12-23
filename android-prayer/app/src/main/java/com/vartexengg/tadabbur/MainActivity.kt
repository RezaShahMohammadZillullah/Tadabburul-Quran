package com.vartexengg.tadabbur

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.AlarmManager
import android.content.Intent
import android.net.Uri
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import android.content.pm.PackageManager
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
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
        // Apply system-bar insets to a native parent, not WebView's own content.
        // WebView can otherwise lay its viewport underneath Android's bottom nav bar.
        val content = android.widget.FrameLayout(this).apply {
            clipToPadding = true
            addView(webView, android.widget.FrameLayout.LayoutParams(
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT
            ))
        }
        ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
            val safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            insets
        }
        setContentView(content)
        ViewCompat.requestApplyInsets(content)
        webView.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    override fun onResume() {
        super.onResume()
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
        fun notificationPermissionStatus(): String = if (Build.VERSION.SDK_INT < 33 ||
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) "granted" else "not_granted"

        @JavascriptInterface
        fun requestNotificationPermission(): String {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread {
                    ActivityCompat.requestPermissions(this@MainActivity,
                        arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4107)
                }
            }
            return notificationPermissionStatus()
        }

        @JavascriptInterface
        fun showNotification(title: String, body: String, tag: String, targetUrl: String): Boolean {
            if (notificationPermissionStatus() != "granted") return false
            return try {
                val manager = getSystemService(NotificationManager::class.java)
                if (Build.VERSION.SDK_INT >= 26) {
                    manager.createNotificationChannel(NotificationChannel("tadabbur_general", "Tadabburul Quran alerts", NotificationManager.IMPORTANCE_DEFAULT))
                }
                val launch = Intent(this@MainActivity, MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    data = Uri.parse(targetUrl)
                    addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                }
                val pending = PendingIntent.getActivity(this@MainActivity, tag.hashCode(), launch,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                val notification = NotificationCompat.Builder(this@MainActivity, "tadabbur_general")
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(title).setContentText(body).setStyle(NotificationCompat.BigTextStyle().bigText(body))
                    .setAutoCancel(true).setContentIntent(pending).setOnlyAlertOnce(true).build()
                manager.notify(tag, tag.hashCode(), notification)
                true
            } catch (_: Exception) { false }
        }

        @JavascriptInterface
        fun testFajrSequence(candidatesJson: String): String = try {
            NativePrayerScheduler(this@MainActivity).testFajrSequence(candidatesJson)
            "started"
        } catch (_: Exception) { "error" }

        @JavascriptInterface
        fun requestAudioPermissions(): String {
            runOnUiThread {
                val alarm = getSystemService(AlarmManager::class.java)
                if (Build.VERSION.SDK_INT >= 31 && !alarm.canScheduleExactAlarms()) {
                    startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                        data = Uri.parse("package:$packageName")
                    })
                }
            }
            val alarm = getSystemService(AlarmManager::class.java)
            return if (Build.VERSION.SDK_INT < 31 || alarm.canScheduleExactAlarms()) "ready" else "permission_required"
        }

        @JavascriptInterface fun syncSchedule(payload: String) { NativePrayerScheduler(this@MainActivity).sync(payload) }
        @JavascriptInterface fun cancelSchedule() { NativePrayerScheduler(this@MainActivity).cancelAll() }
    }
}
