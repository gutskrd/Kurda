package app.hevalo.chime

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.os.SystemClock
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

/**
 * The app's short sounds: chimes, the garden and the typewriter's keys. A media player for each would hold the page up
 * while it is made and keep one of the few decoders a phone has. The phone's own pool reads a file once and then plays it
 * from memory, several at a time. Everything about the pool is done on a thread of its own, one thing after another.
 */
class HevaloChimeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val hand = Executors.newSingleThreadExecutor()
  private var pool: SoundPool? = null

  /** The pool's own numbers for the sounds it has been given, by name, and those it has finished reading. */
  private val sounds = HashMap<String, Int>()
  private val read = HashSet<Int>()

  /** Played before they were read: how loud, and when. */
  private class Early(val volume: Float, val at: Long)

  private val early = HashMap<Int, Early>()

  override fun definition() = ModuleDefinition {
    Name("HevaloChime")

    Function("has") { name: String -> file(name) != 0 }

    Function("ready") { name: String -> then { sound(name) } }

    Function("play") { name: String, volume: Double, evenSilent: Boolean ->
      then { if (evenSilent || !silenced()) play(name, volume.toFloat()) }
    }

    OnActivityEntersBackground { then { pool?.autoPause() } }

    OnDestroy {
      then {
        pool?.release()
        pool = null
      }
      hand.shutdown()
    }
  }

  private fun then(work: () -> Unit) {
    if (!hand.isShutdown) hand.execute(work)
  }

  private fun file(name: String) = context.resources.getIdentifier(name, "raw", context.packageName)

  /** Switched to silent or to vibrate. */
  private fun silenced() = (context.getSystemService(Context.AUDIO_SERVICE) as AudioManager).ringerMode != AudioManager.RINGER_MODE_NORMAL

  private fun made(): SoundPool {
    pool?.let { return it }
    // Heard on the same volume as every other sound of the app, and mixed with whatever else plays.
    val heard = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    val now = SoundPool.Builder().setMaxStreams(AT_ONCE).setAudioAttributes(heard).build()
    now.setOnLoadCompleteListener { _, sound, failed -> then { wasRead(sound, failed != 0) } }
    pool = now
    return now
  }

  /** The pool's number for a sound, which it starts to read if it is new; null for one the app does not pack. */
  private fun sound(name: String): Int? {
    sounds[name]?.let { return it }
    val file = file(name)
    if (file == 0) return null
    return made().load(context, file, 1).also { sounds[name] = it }
  }

  private fun wasRead(sound: Int, failed: Boolean) {
    val asked = early.remove(sound)
    if (failed) {
      sounds.values.remove(sound)
      return
    }
    read.add(sound)
    // A chime that comes long after its touch is worse than none.
    if (asked != null && SystemClock.elapsedRealtime() - asked.at < TOO_LATE_MS) start(sound, asked.volume)
  }

  private fun play(name: String, volume: Float) {
    val sound = sound(name) ?: return
    if (read.contains(sound)) start(sound, volume) else early[sound] = Early(volume, SystemClock.elapsedRealtime())
  }

  private fun start(sound: Int, volume: Float) {
    pool?.play(sound, volume, volume, 1, 0, 1f)
  }

  private companion object {
    /** A fast writer's keys ring into each other; past this many the oldest gives way. */
    const val AT_ONCE = 8
    const val TOO_LATE_MS = 400L
  }
}
