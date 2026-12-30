package com.vartexengg.tadabbur

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.media.AudioAttributes as PlatformAudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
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
    private var adhanScheduled = false
    private var playAtMs = 0L
    private var focusRequest: AudioFocusRequest? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
        startForeground(4108, notification())
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return try {
            handlePlayback(intent, startId)
        } catch (error: Exception) {
            AudioDiagnostics.report(this, "ওয়াক্তের অডিও চালু করা যায়নি", error)
            stopPlayback()
            START_NOT_STICKY
        }
    }

    private fun handlePlayback(intent: Intent?, startId: Int): Int {
        val event = try {
            JSONObject(intent?.getStringExtra("event_json") ?: "")
        } catch (error: Exception) {
            AudioDiagnostics.report(this, "অডিওর তথ্য পড়া যায়নি", error)
            stopSelf(startId)
            return START_NOT_STICKY
        }

        val segments = event.optJSONObject("dua")?.optJSONArray("segments")
        hasDua = segments != null && segments.length() > 0
        duaStarted = false
        adhanStarted = false
        adhanScheduled = false
        playAtMs = event.optLong("playAt", event.optLong("alarmAt"))
        val attrs = AudioAttributes.Builder().setUsage(C.USAGE_ALARM)
            .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build()

        handler.removeCallbacksAndMessages(null)
        releaseFocus()
        duaPlayer?.release()
        adhanPlayer?.release()
        duaPlayer = null
        adhanPlayer = null

        adhanPlayer = ExoPlayer.Builder(this).build().apply {
            // Media3 automatic focus handling rejects USAGE_ALARM. Request focus explicitly
            // immediately before playback instead.
            setAudioAttributes(attrs, false)
            repeatMode = Player.REPEAT_MODE_OFF
            addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(state: Int) {
                    if (state == Player.STATE_READY && !hasDua && !adhanStarted) {
                        adhanStarted = true
                        startAtWaqt(this@apply)
                    }
                    if (state == Player.STATE_ENDED && adhanStarted) stopPlayback()
                }

                override fun onPlayerError(error: PlaybackException) {
                    AudioDiagnostics.report(this@PrayerPlaybackService, "আজান বাজানো যায়নি", error)
                    stopPlayback()
                }
            })
            setMediaItem(MediaItem.fromUri(
                RawResourceDataSource.buildRawResourceUri(R.raw.mecca_adhan_two_takbirs)
            ))
            prepare()
        }

        if (hasDua) {
            duaPlayer = ExoPlayer.Builder(this).build().apply {
                setAudioAttributes(attrs, false)
                addListener(object : Player.Listener {
                    override fun onPlaybackStateChanged(state: Int) {
                        if (state == Player.STATE_READY && !duaStarted) {
                            duaStarted = true
                            startAtWaqt(this@apply)
                        }
                        if (state == Player.STATE_ENDED) {
                            scheduleAdhanAfterDua()
                        }
                    }

                    override fun onPlayerError(error: PlaybackException) {
                        AudioDiagnostics.report(this@PrayerPlaybackService, "Dua বাজানো যায়নি", error)
                        scheduleAdhanAfterDua()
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

    /** Start the bundled two-takbir Adhan exactly once, 500 ms after Dua completion. */
    private fun scheduleAdhanAfterDua() {
        if (adhanStarted || adhanScheduled) return
        adhanScheduled = true
        handler.postDelayed({
            adhanScheduled = false
            if (adhanStarted) return@postDelayed
            val player = adhanPlayer
            if (player == null) {
                stopPlayback()
                return@postDelayed
            }
            adhanStarted = true
            playWithFocus(player)
        }, 500L)
    }

    private fun startAtWaqt(target: ExoPlayer) {
        val delay = (playAtMs - System.currentTimeMillis()).coerceAtLeast(0L)
        handler.postDelayed({ playWithFocus(target) }, delay)
    }

    /** One Android audio-focus request is shared by the Dua and its following Adhan. */
    private fun playWithFocus(target: ExoPlayer) {
        if (focusRequest == null) {
            val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(
                    PlatformAudioAttributes.Builder()
                        .setUsage(PlatformAudioAttributes.USAGE_ALARM)
                        .setContentType(PlatformAudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .setOnAudioFocusChangeListener({ change ->
                    if (change == AudioManager.AUDIOFOCUS_LOSS ||
                        change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                        stopPlayback()
                    }
                }, handler)
                .build()

            val result = getSystemService(AudioManager::class.java).requestAudioFocus(request)
            if (result != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                AudioDiagnostics.report(this, "অন্য অডিও বা কল চলায় ওয়াক্তের অডিও বাজানো হয়নি")
                stopPlayback()
                return
            }
            focusRequest = request
        }
        target.play()
    }

    private fun releaseFocus() {
        focusRequest?.let {
            getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it)
        }
        focusRequest = null
    }

    private fun stopPlayback() {
        handler.removeCallbacksAndMessages(null)
        releaseFocus()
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
            .setContentText("ওয়াক্তের অডিও চলছে").setOngoing(true).build()

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        releaseFocus()
        duaPlayer?.release()
        adhanPlayer?.release()
        duaPlayer = null
        adhanPlayer = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
