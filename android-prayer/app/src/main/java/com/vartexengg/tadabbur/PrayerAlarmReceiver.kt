package com.vartexengg.tadabbur

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONArray

class PrayerAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("event_id") ?: return
        val prefs = context.getSharedPreferences("waqt_prayer_audio", Context.MODE_PRIVATE)
        val events = JSONArray(prefs.getString("prepared_events", "[]") ?: "[]")
        val remaining = JSONArray()
        var matched: org.json.JSONObject? = null
        for (i in 0 until events.length()) {
            val event = events.optJSONObject(i) ?: continue
            if (event.optString("id") == id) matched = event else remaining.put(event)
        }
        if (matched == null) return
        prefs.edit().putString("prepared_events", remaining.toString()).apply()
        context.startForegroundService(
            Intent(context, PrayerPlaybackService::class.java)
                .putExtra("event_json", matched.toString())
        )
    }
}
