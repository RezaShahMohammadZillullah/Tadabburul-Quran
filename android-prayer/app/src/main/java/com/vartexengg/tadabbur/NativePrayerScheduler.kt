package com.vartexengg.tadabbur

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.MediaMetadataRetriever
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.Collections
import java.util.concurrent.Executors
import kotlin.math.max

class NativePrayerScheduler(private val context: Context) {
    private val prefs = context.getSharedPreferences("waqt_prayer_audio", Context.MODE_PRIVATE)

    fun sync(payload: String) {
        worker.execute {
            try {
                cancelPendingAlarms()
                val root = JSONObject(payload)
                val events = root.optJSONArray("events") ?: JSONArray()
                val candidates = root.optJSONArray("candidates") ?: JSONArray()
                // Prepare valid Daily Azkar once. Fajr and Maghrib use separate,
                // stable per-day pools so a resync never changes an assigned Waqt Dua.
                val orderedDuas = if ((0 until events.length()).any {
                    val prayer = events.optJSONObject(it)?.optString("prayer")
                    prayer == "fajr" || prayer == "maghrib"
                }) prepareOrderedDuas(candidates) else emptyList()
                val fajrDuas = orderedDuas.filterIndexed { index, _ -> index % 2 == 0 }
                val maghribDuas = orderedDuas.filterIndexed { index, _ -> index % 2 == 1 }
                val prepared = JSONArray()
                for (i in 0 until events.length()) {
                    val source = events.getJSONObject(i)
                    val waqt = source.getLong("waqt")
                    if (waqt <= System.currentTimeMillis()) continue
                    val prayer = source.getString("prayer")
                    val event = JSONObject().put("id", source.getString("id"))
                        .put("prayer", prayer).put("waqt", waqt)
                    val now = System.currentTimeMillis()
                    if (prayer == "fajr" || prayer == "maghrib") {
                        val dayKey = source.optString("dateKey", "")
                        val pool = if (prayer == "fajr") fajrDuas else maghribDuas
                        val dua = duaForWaqt(pool.ifEmpty { orderedDuas }, dayKey, waqt)
                        val duration = dua?.optLong("durationMs") ?: 0L
                        val requestedDuaStart = waqt - duration - 500L
                        if (dua != null && duration > 0 && requestedDuaStart > now + 1500L) {
                            event.put("dua", dua)
                                .put("playAt", requestedDuaStart)
                                .put("alarmAt", requestedDuaStart - 1500L)
                        } else {
                            // If there is no time for the complete Dua, preserve the prayer Adhan.
                            event.put("duaUnavailable", true)
                                .put("playAt", waqt)
                                .put("alarmAt", max(now + 50L, waqt - 1000L))
                        }
                    } else {
                        event.put("playAt", waqt)
                            .put("alarmAt", max(now + 50L, waqt - 1000L))
                    }
                    if (event.getLong("alarmAt") > System.currentTimeMillis()) prepared.put(event)
                }
                prefs.edit().putString("last_payload", payload)
                    .putString("prepared_events", prepared.toString()).apply()
                schedulePrepared(prepared)
            } catch (error: Exception) {
                prefs.edit().putString("last_status", "error:${error.message}").apply()
            }
        }
    }

    fun testFajrSequence(candidatesJson: String) {
        val testId = "manual-fajr-test-${System.currentTimeMillis()}"
        // Prepare the selected Daily Azkar clip while the Settings screen is open,
        // then start the media-playback foreground service once with the ready event.
        worker.execute {
            try {
                val candidates = JSONArray(candidatesJson)
                var dua: JSONObject? = null
                for (i in 0 until candidates.length()) {
                    val candidate = candidates.optJSONObject(i) ?: continue
                    dua = try { prepareCandidate(candidate) } catch (_: Exception) { null }
                    if (dua != null) break
                }
                dua ?: throw IllegalStateException("No playable Daily Azkar Dua is available")
                val now = System.currentTimeMillis()
                val event = JSONObject()
                    .put("id", testId)
                    .put("prayer", "fajr")
                    .put("waqt", now)
                    .put("playAt", now)
                    .put("alarmAt", now)
                    .put("dua", dua)
                context.startForegroundService(
                    Intent(context, PrayerPlaybackService::class.java)
                        .putExtra("event_json", event.toString())
                )
                prefs.edit().putString("last_status", "fajr_test_started").apply()
            } catch (error: Exception) {
                prefs.edit().putString("last_status", "fajr_test_error:" + error.message).apply()
            }
        }
    }

    /** Plays only the packaged Adhan immediately; this test does not enable the daily schedule. */
    fun testAdhanOnly() {
        worker.execute {
            try {
                val now = System.currentTimeMillis()
                val event = JSONObject()
                    .put("id", "manual-adhan-test-$now")
                    .put("prayer", "isha")
                    .put("waqt", now)
                    .put("playAt", now)
                    .put("alarmAt", now)
                context.startForegroundService(
                    Intent(context, PrayerPlaybackService::class.java)
                        .putExtra("event_json", event.toString())
                )
                prefs.edit().putString("last_status", "adhan_test_started").apply()
            } catch (error: Exception) {
                prefs.edit().putString("last_status", "adhan_test_error:" + error.message).apply()
                AudioDiagnostics.report(context, "আজান টেস্ট চালু করা যায়নি", error)
            }
        }
    }

    fun cancelAll() {
        cancelPendingAlarms()
        context.stopService(Intent(context, PrayerPlaybackService::class.java))
        prefs.edit().remove("prepared_events").remove("last_payload").apply()
    }

    private fun cancelPendingAlarms() {
        val old = JSONArray(prefs.getString("prepared_events", "[]") ?: "[]")
        val alarm = context.getSystemService(AlarmManager::class.java)
        for (i in 0 until old.length()) {
            val id = old.optJSONObject(i)?.optString("id") ?: continue
            alarm.cancel(pendingIntent(id))
        }
    }

    private fun prepareOrderedDuas(candidates: JSONArray): List<JSONObject> {
        val prepared = ArrayList<JSONObject>()
        for (i in 0 until candidates.length()) {
            val candidate = candidates.optJSONObject(i) ?: continue
            try {
                prepareCandidate(candidate)?.let { prepared.add(it) }
            } catch (_: Exception) {
                // Skip an unavailable Daily Azkar item; other items and Adhan remain usable.
            }
        }
        return prepared.sortedWith(
            compareBy<JSONObject> { it.optLong("durationMs") }
                .thenBy { it.optInt("id") }
        )
    }

    private fun prepareCandidate(candidate: JSONObject): JSONObject? {
        val sourceSegments = candidate.optJSONArray("segments") ?: return null
        if (sourceSegments.length() == 0) return null
        val output = JSONArray()
        var total = 0L
        for (i in 0 until sourceSegments.length()) {
            val segment = sourceSegments.getJSONObject(i)
            val chapter = segment.getInt("ch")
            val verse = segment.getInt("v")
            val file = cachedVerse(chapter, verse)
            val range = clipRange(segment, chapter, verse, file)
            if (range.second - range.first < 250) return null
            total += range.second - range.first
            output.put(JSONObject().put("path", file.absolutePath)
                .put("startMs", range.first).put("endMs", range.second))
        }
        if (total <= 0L) return null
        return JSONObject().put("id", candidate.getInt("id"))
            .put("durationMs", total).put("segments", output)
    }

    private fun duaForWaqt(pool: List<JSONObject>, dateKey: String, waqt: Long): JSONObject? {
        if (pool.isEmpty()) return null
        // The date key is generated by the web app in the selected prayer-location
        // timezone. It keeps the same Waqt's Dua stable across app opens/resyncs.
        val stableDateKey = dateKey.ifBlank {
            java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date(waqt))
        }
        val dayOfYear = try {
            val parsed = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).parse(stableDateKey)
            val calendar = java.util.Calendar.getInstance().apply { time = parsed ?: java.util.Date(waqt) }
            calendar.get(java.util.Calendar.DAY_OF_YEAR)
        } catch (_: Exception) {
            java.util.Calendar.getInstance().apply { timeInMillis = waqt }
                .get(java.util.Calendar.DAY_OF_YEAR)
        }
        // Each prayer advances through its own duration-sorted half of the catalog.
        // A given prayer therefore repeats its same assigned Dua on same-day resyncs,
        // while Fajr and Maghrib never share that day's selected item.
        val index = Math.floorMod(dayOfYear - 1, pool.size)
        return JSONObject(pool[index].toString())
    }

    private fun cachedVerse(chapter: Int, verse: Int): File {
        val dir = File(context.filesDir, "prayer-audio").apply { mkdirs() }
        val file = File(dir, "%03d%03d.mp3".format(chapter, verse))
        if (file.exists() && file.length() > 1024) return file
        val url = "https://verses.quran.foundation/Alafasy/mp3/%03d%03d.mp3".format(chapter, verse)
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 12000
        connection.readTimeout = 20000
        connection.setRequestProperty("User-Agent", "TadabburulQuran-Android/1.0")
        try {
            connection.inputStream.use { input -> file.outputStream().use { output -> input.copyTo(output) } }
        } finally { connection.disconnect() }
        if (file.length() <= 1024) throw IllegalStateException("Arabic audio download failed")
        return file
    }

    private fun clipRange(segment: JSONObject, chapter: Int, verse: Int, file: File): Pair<Long, Long> {
        val retriever = MediaMetadataRetriever()
        val duration = try {
            retriever.setDataSource(file.absolutePath)
            retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
        } finally { retriever.release() }
        if (duration <= 0) throw IllegalStateException("Audio duration unavailable")
        val fromWord = segment.optInt("wFrom", 0)
        val toWord = segment.optInt("wTo", 0)
        if (fromWord == 0 && toWord == 0) return 0L to duration
        val url = URL("https://api.quran.com/api/v4/chapter_recitations/7/$chapter?segments=true")
        val connection = url.openConnection() as HttpURLConnection
        connection.connectTimeout = 12000
        connection.readTimeout = 20000
        val json = try { connection.inputStream.bufferedReader().use { JSONObject(it.readText()) } }
        finally { connection.disconnect() }
        val timestamps = json.optJSONObject("audio_file")?.optJSONArray("timestamps") ?: JSONArray()
        var verseData: JSONObject? = null
        for (i in 0 until timestamps.length()) {
            val item = timestamps.optJSONObject(i) ?: continue
            if (item.optString("verse_key") == "$chapter:$verse") { verseData = item; break }
        }
        val ts = verseData ?: throw IllegalStateException("Word timestamps unavailable")
        val base = ts.optLong("timestamp_from")
        val words = ts.optJSONArray("segments") ?: JSONArray()
        var start: Long? = null
        var end: Long? = null
        for (i in 0 until words.length()) {
            val word = words.optJSONArray(i) ?: continue
            val position = word.optInt(0)
            if (fromWord > 0 && position >= fromWord && start == null) start = max(0L, word.optLong(1) - base - 50L)
            if (toWord > 0 && position <= toWord) end = word.optLong(2) - base + 110L
        }
        val startMs = (start ?: 0L).coerceIn(0L, duration - 1)
        val endMs = (end ?: duration).coerceIn(startMs + 1, duration)
        return startMs to endMs
    }

    private fun schedulePrepared(events: JSONArray) {
        val alarm = context.getSystemService(AlarmManager::class.java)
        if (Build.VERSION.SDK_INT >= 31 && !alarm.canScheduleExactAlarms()) {
            prefs.edit().putString("last_status", "permission_required").apply()
            return
        }
        for (i in 0 until events.length()) {
            val event = events.getJSONObject(i)
            alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, event.getLong("alarmAt"),
                pendingIntent(event.getString("id")))
        }
    }

    private fun pendingIntent(id: String): PendingIntent {
        val intent = Intent(context, PrayerAlarmReceiver::class.java).putExtra("event_id", id)
        return PendingIntent.getBroadcast(context, id.hashCode(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    companion object {
        private val worker = Executors.newSingleThreadExecutor()
        fun restore(context: Context) {
            val prefs = context.getSharedPreferences("waqt_prayer_audio", Context.MODE_PRIVATE)
            val stored = JSONArray(prefs.getString("prepared_events", "[]") ?: "[]")
            val future = JSONArray()
            val now = System.currentTimeMillis()
            for (i in 0 until stored.length()) {
                val event = stored.optJSONObject(i) ?: continue
                if (event.optLong("alarmAt") > now) future.put(event)
            }
            prefs.edit().putString("prepared_events", future.toString()).apply()
            NativePrayerScheduler(context).schedulePrepared(future)
        }
    }
}
