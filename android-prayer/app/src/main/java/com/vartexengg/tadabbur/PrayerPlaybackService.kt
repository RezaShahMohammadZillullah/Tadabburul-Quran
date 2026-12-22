package com.vartexengg.tadabbur

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.PlaybackException
import androidx.media3.datasource.RawResourceDataSource
import androidx.media3.exoplayer.ExoPlayer
import org.json.JSONObject
import java.io.File

class PrayerPlaybackService : Service() {
    private var duaPlayer: ExoPlayer? = null
    private var adhanPlayer: ExoPlayer? = null
    private val handler = Handler(Looper.getMainLooper())
    private var hasDua = false
    private var duaStarted = false
    private var adhanStarted = false
    private var playAtMs = 0L

    override fun onCreate() {
        super.onCreate()
        createChannel()
        startForeground(4108, notification())
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // The test flow first starts a foreground-only preparation phase while the
        // Activity is visible. Keep that service instance alive for the later event_json
        // command; START_NOT_STICKY here can leave the second start command racing a
        // service instance that Android is allowed not to recreate.
        if (intent?.getBooleanExtra("prepare_only", false) == true) {
            return START_STICKY
        }
        val eventJson = intent?.getStringExtra("event_json")
            ?: run {
                stopSelf(startId)
                return START_NOT_STICKY
            }
        val event = try { JSONObject(eventJson) }
        catch (_: Exception) { stopSelf(startId); return START_NOT_STICKY }
        val segments = event.optJSONObject("dua")?.optJSONArray("segments")
        hasDua = segments != null && segments.length() > 0
        duaStarted = false
        adhanStarted = false
        playAtMs = event.optLong("playAt", event.optLong("alarmAt"))
        val attrs = AudioAttributes.Builder().setUsage(C.USAGE_ALARM)
            .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build()

        duaPlayer?.release()
        adhanPlayer?.release()
        adhanPlayer = ExoPlayer.Builder(this).build().apply {
            setAudioAttributes(attrs, true)
            addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(state: Int) {
                    if (state == Player.STATE_READY && !hasDua && !adhanStarted) {
                        adhanStarted = true
                        startAtWaqt(this@apply)
                    }
                    if (state == Player.STATE_ENDED && adhanStarted) stopPlayback()
                }
            })
            setMediaItem(MediaItem.fromUri(
                RawResourceDataSource.buildRawResourceUri(R.raw.mecca_adhan_two_takbirs)
            ))
            prepare()
        }

        if (hasDua) {
            duaPlayer = ExoPlayer.Builder(this).build().apply {
                setAudioAttributes(attrs, true)
                addListener(object : Player.Listener {
                    override fun onPlaybackStateChanged(state: Int) {
                        if (state == Player.STATE_READY && !duaStarted) {
                            duaStarted = true
                            startAtWaqt(this@apply)
                        }
                        if (state == Player.STATE_ENDED) {
                            // Adhan is already prepared; the silence is exactly 500 ms after Dua completion.
                            handler.postDelayed({
                                adhanStarted = true
                                adhanPlayer?.play()
                            }, 500L)
                        }
                    }
                    override fun onPlayerError(error: PlaybackException) {
                        // A broken cached Dua must not suppress the prayer Adhan.
                        if (!adhanStarted) {
                            adhanStarted = true
                            adhanPlayer?.let { startAtWaqt(it) }
                        }
                    }
                })
            }
            val items = ArrayList<MediaItem>()
            for (i in 0 until segments!!.length()) {
                val clip = segments.getJSONObject(i)
                val file = File(clip.getString("path"))
                if (!file.exists()) continue
                val clipping = MediaItem.ClippingConfiguration.Builder()
                    .setStartPositionMs(clip.getLong("startMs"))
                    .setEndPositionMs(clip.getLong("endMs")).build()
                items.add(MediaItem.Builder().setUri(file.toURI().toString())
                    .setClippingConfiguration(clipping).build())
            }
            if (items.isEmpty()) {
                hasDua = false
                adhanStarted = true
                adhanPlayer?.let { startAtWaqt(it) }
            } else {
                duaPlayer?.setMediaItems(items)
                duaPlayer?.prepare()
            }
        }
        return START_NOT_STICKY
    }

    private fun startAtWaqt(target: ExoPlayer) {
        val delay = (playAtMs - System.currentTimeMillis()).coerceAtLeast(0L)
        handler.postDelayed({ target.play() }, delay)
    }

    private fun stopPlayback() {
        duaPlayer?.release()
        adhanPlayer?.release()
        duaPlayer = null
        adhanPlayer = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val channel = NotificationChannel("waqt_audio", "Prayer audio", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun notification(): Notification =
        NotificationCompat.Builder(this, "waqt_audio")
            .setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
            .setContentTitle("তাদাব্বুরুল কুরআন")
            .setContentText("ওয়াক্তের অডিও চলছে").setOngoing(true).build()

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        duaPlayer?.release()
        adhanPlayer?.release()
        duaPlayer = null
        adhanPlayer = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
