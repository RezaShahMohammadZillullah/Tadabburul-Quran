package com.vartexengg.tadabbur

import android.Manifest
import android.app.Activity
import android.app.AlarmManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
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
            addJavascriptInterface(PrayerAudioJavascriptBridge(this@MainActivity), "AndroidPrayerAudio")
        }
        setContentView(webView)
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
        fun requestAudioPermissions(): String {
            runOnUiThread {
                val alarm = getSystemService(AlarmManager::class.java)
                if (Build.VERSION.SDK_INT >= 31 && !alarm.canScheduleExactAlarms()) {
                    startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                        data = Uri.parse("package:$packageName")
                    })
                }
                if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(this@MainActivity,
                        arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4107)
                }
            }
            val alarm = getSystemService(AlarmManager::class.java)
            return if (Build.VERSION.SDK_INT < 31 || alarm.canScheduleExactAlarms()) "ready" else "permission_required"
        }

        @JavascriptInterface fun syncSchedule(payload: String) { NativePrayerScheduler(this@MainActivity).sync(payload) }
        @JavascriptInterface fun cancelSchedule() { NativePrayerScheduler(this@MainActivity).cancelAll() }
    }
}
