import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;

/**
 * A finger that flicks over the phone as a real one does: `Flick <x> <from y> <to y> <ms> [times] [pause in ms] [sway]`. The
 * phone's own `input swipe` waits for the app after every step, so on a slow machine the finger seems to rest before it
 * lifts, and the page springs back instead of turning. This one tells where it is every 8 ms, whoever is listening. With a
 * sway it goes to and fro on its way, so far to either side, as one does that fills a sky with a brush.
 */
public final class Flick {
  private static final int STEP_MS = 8;
  /** InputManager: hands an event over without waiting for it to be dealt with. */
  private static final int WAIT_FOR_NOBODY = 0;

  public static void main(String[] args) throws Exception {
    float x = Float.parseFloat(args[0]);
    float from = Float.parseFloat(args[1]);
    float to = Float.parseFloat(args[2]);
    long length = Long.parseLong(args[3]);
    int times = args.length > 4 ? Integer.parseInt(args[4]) : 1;
    long pause = args.length > 5 ? Long.parseLong(args[5]) : 0;
    float sway = args.length > 6 ? Float.parseFloat(args[6]) : 0;
    Object phone = Class.forName("android.hardware.input.InputManagerGlobal").getMethod("getInstance").invoke(null);
    Method touch = phone.getClass().getMethod("injectInputEvent", InputEvent.class, int.class);
    for (int i = 0; i < times; i++) {
      long down = SystemClock.uptimeMillis();
      put(phone, touch, MotionEvent.ACTION_DOWN, down, down, x, from);
      for (long at = STEP_MS; at < length; at += STEP_MS) {
        SystemClock.sleep(Math.max(0, down + at - SystemClock.uptimeMillis()));
        put(phone, touch, MotionEvent.ACTION_MOVE, down, down + at, aside(x, sway, at), from + (to - from) * at / length);
      }
      SystemClock.sleep(Math.max(0, down + length - SystemClock.uptimeMillis()));
      put(phone, touch, MotionEvent.ACTION_UP, down, down + length, aside(x, sway, length), to);
      SystemClock.sleep(pause);
    }
  }

  private static float aside(float x, float sway, long at) {
    return x + sway * (float) Math.sin(at / 130.0);
  }

  private static void put(Object phone, Method touch, int what, long down, long now, float x, float y) throws Exception {
    MotionEvent event = MotionEvent.obtain(down, now, what, x, y, 0);
    event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
    touch.invoke(phone, event, WAIT_FOR_NOBODY);
    event.recycle();
  }
}
