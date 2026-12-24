package com.vartexengg.tadabbur

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Sends a generated PNG card to Android's real share chooser using a scoped content URI. */
class CardShareJavascriptBridge(private val activity: Activity) {
    @JavascriptInterface
    fun sharePng(base64Png: String, fileName: String): String {
        if (base64Png.isBlank() || base64Png.length > 16_000_000) return "invalid_payload"

        val bytes = try {
            Base64.decode(base64Png, Base64.DEFAULT)
        } catch (_: IllegalArgumentException) {
            return "invalid_base64"
        }
        if (bytes.size < 8 || bytes.size > 12 * 1024 * 1024) return "invalid_size"
        val pngSignature = byteArrayOf(
            0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
        )
        if (!bytes.copyOfRange(0, 8).contentEquals(pngSignature)) return "invalid_png"

        return try {
            val directory = File(activity.cacheDir, "shared-cards").apply { mkdirs() }
            // Keep the cache bounded; shared files are temporary hand-off copies.
            directory.listFiles()?.forEach { old ->
                if (System.currentTimeMillis() - old.lastModified() > 24L * 60L * 60L * 1000L) {
                    old.delete()
                }
            }
            val safeName = fileName.substringAfterLast('/')
                .replace(Regex("[^A-Za-z0-9._-]"), "_")
                .take(80)
                .let { if (it.endsWith(".png", ignoreCase = true)) it else "$it.png" }
            val imageFile = File(directory, "${System.currentTimeMillis()}-$safeName")
            imageFile.writeBytes(bytes)

            val uri = FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.fileprovider",
                imageFile
            )
            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                type = "image/png"
                putExtra(Intent.EXTRA_STREAM, uri)
                clipData = ClipData.newUri(activity.contentResolver, "Tadabbur card", uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooserStarted = CountDownLatch(1)
            var launchSucceeded = false
            activity.runOnUiThread {
                try {
                    activity.startActivity(Intent.createChooser(sendIntent, "Share Tadabbur card"))
                    launchSucceeded = true
                } catch (_: Exception) {
                    imageFile.delete()
                } finally {
                    chooserStarted.countDown()
                }
            }
            if (!chooserStarted.await(5, TimeUnit.SECONDS) || !launchSucceeded) {
                imageFile.delete()
                return "error"
            }
            "opening"
        } catch (_: Exception) {
            "error"
        }
    }
}
