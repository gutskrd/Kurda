import android.content.AttributionSource;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Looper;
import android.os.Process;

/**
 * Speaks into the microphone of one app, from inside the phone, since the machine it is emulated on has no microphone.
 * `Speak <the app's number> <seconds>` hums in syllables for as long as told. The phone's own sound routing carries it,
 * which only its shell may ask for and which no published class offers.
 */
public final class Speak {
  private static final int RATE = 48000;
  /** AudioMixingRule: a mix that is put into recordings, and the app whose recordings those are. */
  private static final int INTO_RECORDINGS = 1;
  private static final int OF_APP = 4;
  /** AudioMix: what is played into it goes to the recording instead of a loudspeaker. */
  private static final int LOOP_BACK = 2;
  /** Held for as long as it speaks: let go, the phone would take it down. */
  private static Object policy;

  public static void main(String[] args) throws Exception {
    Looper.prepareMainLooper();
    long seconds = Long.parseLong(args[1]);
    Thread end = new Thread(() -> {
      try {
        Thread.sleep(seconds * 1000);
      } catch (InterruptedException e) {
        // Told to end sooner.
      }
      System.exit(0);
    });
    end.start();
    try {
      hum(mouth(Integer.valueOf(args[0])));
    } catch (Throwable e) {
      e.printStackTrace(System.out);
      System.exit(1);
    }
  }

  private static AudioTrack mouth(Integer app) throws Exception {
    String kit = "android.media.audiopolicy.";
    Object rule = make(kit + "AudioMixingRule$Builder");
    ask(rule, "setTargetMixRole", int.class, INTO_RECORDINGS);
    rule.getClass().getMethod("addMixRule", int.class, Object.class).invoke(rule, OF_APP, app);
    Class<?> ruleClass = Class.forName(kit + "AudioMixingRule");
    Object mix = Class.forName(kit + "AudioMix$Builder").getConstructor(ruleClass).newInstance(ask(rule, "build"));
    AudioFormat format =
        new AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build();
    ask(mix, "setFormat", AudioFormat.class, format);
    ask(mix, "setRouteFlags", int.class, LOOP_BACK);
    Object made = ask(mix, "build");
    Object asked = Class.forName(kit + "AudioPolicy$Builder").getConstructor(Context.class).newInstance(new Shell());
    ask(asked, "addMix", made.getClass(), made);
    policy = ask(asked, "build");
    var register = AudioManager.class.getDeclaredMethod("registerAudioPolicyStatic", policy.getClass());
    register.setAccessible(true);
    System.out.println("taken up with " + register.invoke(null, policy));
    AudioTrack track = (AudioTrack) ask(policy, "createAudioTrackSource", made.getClass(), made);
    if (track == null) throw new IllegalStateException("The phone gives nothing to speak into.");
    System.out.println("speaking, " + (track.getState() == AudioTrack.STATE_INITIALIZED ? "ready" : "not ready"));
    return track;
  }

  /** Three syllables a second on a low voice's note, with what lies over it. */
  private static void hum(AudioTrack track) {
    track.play();
    short[] part = new short[RATE / 50];
    for (long at = 0; ; ) {
      for (int i = 0; i < part.length; i += 1, at += 1) {
        double time = (double) at / RATE;
        double note = 2 * Math.PI * 140 * time;
        double syllable = Math.pow(Math.sin(Math.PI * 3 * time), 2) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.7 * time));
        part[i] = (short) (14000 * syllable * (Math.sin(note) + 0.5 * Math.sin(2 * note) + 0.3 * Math.sin(3 * note)) / 1.8);
      }
      int written = track.write(part, 0, part.length);
      if (written < 0) throw new IllegalStateException("Speaking ended with " + written);
    }
  }

  private static Object make(String name) throws Exception {
    return Class.forName(name).getConstructor().newInstance();
  }

  private static Object ask(Object of, String what) throws Exception {
    return of.getClass().getMethod(what).invoke(of);
  }

  private static Object ask(Object of, String what, Class<?> kind, Object with) throws Exception {
    return of.getClass().getMethod(what, kind).invoke(of, with);
  }

  /** The phone's shell, as which this program runs, in the words the sound system asks for it. */
  private static final class Shell extends ContextWrapper {
    Shell() {
      super(null);
    }

    @Override
    public String getPackageName() {
      return "com.android.shell";
    }

    @Override
    public String getOpPackageName() {
      return getPackageName();
    }

    @Override
    public AttributionSource getAttributionSource() {
      return new AttributionSource.Builder(Process.myUid()).setPackageName(getPackageName()).build();
    }

    @Override
    public Context getApplicationContext() {
      return this;
    }

    @Override
    public int checkCallingOrSelfPermission(String permission) {
      return PackageManager.PERMISSION_GRANTED;
    }
  }
}
