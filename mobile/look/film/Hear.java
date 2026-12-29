import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.os.Looper;
import java.io.File;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Writes down what the phone plays, from inside it, since the machine it is emulated on has no loudspeaker it can use.
 * `Hear <file.wav> [bell]` listens until `<file.wav>.stop` is there. It says when it heard the first moment, by the
 * phone's clock, and how loud the loudest was; with `bell` it plays one itself, to be heard.
 */
public final class Hear {
  private static final int RATE = 48000;
  private static final int FRAME = 4;

  public static void main(String[] args) throws Exception {
    Looper.prepareMainLooper();
    int least = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT);
    AudioRecord ear =
        new AudioRecord(MediaRecorder.AudioSource.REMOTE_SUBMIX, RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT, Math.max(least, RATE * FRAME));
    if (ear.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("The phone does not let itself be heard.");
    File stop = new File(args[0] + ".stop");
    ear.startRecording();
    if (args.length > 1) bell();
    byte[] part = new byte[RATE * FRAME / 50];
    int written = 0;
    int loudest = 0;
    try (RandomAccessFile out = new RandomAccessFile(args[0], "rw")) {
      out.setLength(0);
      out.write(head(0));
      while (!stop.exists()) {
        int read = ear.read(part, 0, part.length);
        if (read < 0) throw new IllegalStateException("Listening ended with " + read);
        if (written == 0) System.out.println("from " + (System.currentTimeMillis() - 1000L * read / (RATE * FRAME)));
        out.write(part, 0, read);
        written += read;
        for (int i = 0; i + 1 < read; i += 2) loudest = Math.max(loudest, Math.abs((part[i + 1] << 8) | (part[i] & 0xff)));
      }
      out.seek(0);
      out.write(head(written));
    }
    ear.stop();
    System.out.println("loudest " + loudest / 32768f);
    // The phone's sound system keeps threads of its own running.
    System.exit(0);
  }

  private static byte[] head(int bytes) {
    return ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        .put("RIFF".getBytes()).putInt(36 + bytes).put("WAVEfmt ".getBytes()).putInt(16)
        .putShort((short) 1).putShort((short) 2).putInt(RATE).putInt(RATE * FRAME).putShort((short) FRAME).putShort((short) 16)
        .put("data".getBytes()).putInt(bytes).array();
  }

  private static void bell() {
    short[] tone = new short[RATE * 2];
    for (int i = 0; i < tone.length; i += 1) tone[i] = (short) (16000 * Math.sin(2 * Math.PI * 880 * (i / 2) / RATE));
    AudioTrack track =
        new AudioTrack(AudioManager.STREAM_MUSIC, RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT, tone.length * 2, AudioTrack.MODE_STATIC);
    track.write(tone, 0, tone.length);
    track.play();
  }
}
