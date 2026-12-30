import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { VideoView, type VideoPlayer } from 'expo-video';
import { decorative } from '../../a11y/a11y';
import { usePostSound } from '../../feed/voice/postSound';
import { sessionAgain, useListening } from '../../recording/audioSession';
import { leaveTurn, takeTurn } from '../../recording/oneVoice';
import { useSteady } from '../../theme/useSteady';

/**
 * One video filling its frame, over its own first picture, which stays until it moves. It is heard as the voices of posts
 * are (feed/voice/postSound.ts): by itself as quietly as the phone's ring switch says, through it once turned on by hand,
 * and not at all once turned off. Whatever else was speaking stops.
 */
export function FilmView({
  player,
  running,
  loop = false,
  onGoing,
  onEnd,
  onFailed,
}: {
  player: VideoPlayer;
  running: boolean;
  loop?: boolean;
  /** It moves, or stands still: paused, or waiting for more of itself. */
  onGoing?: (going: boolean) => void;
  onEnd?: () => void;
  onFailed?: () => void;
}): React.JSX.Element {
  const sound = usePostSound();
  const [shown, setShown] = useState(false);
  const [going, setGoing] = useState(false);
  const moves = useSteady((now: boolean) => {
    setGoing(now);
    onGoing?.(now);
  });
  const begun = useRef(false);
  const ended = useSteady(() => {
    begun.current = false;
    onEnd?.();
  });
  const failed = useSteady(() => onFailed?.());

  useEffect(() => {
    const heard = [
      player.addListener('playingChange', (e) => moves(e.isPlaying)),
      player.addListener('playToEnd', () => ended()),
      player.addListener('statusChange', (e) => {
        if (e.status === 'error') failed();
      }),
    ];
    if (player.status === 'error') failed();
    return () => {
      for (const one of heard) one.remove();
    };
  }, [player, moves, ended, failed]);

  useEffect(() => {
    player.loop = loop;
    if (!running) return player.pause();
    // Come back to or over, it starts again; held for a moment, it goes on.
    if (!begun.current && player.currentTime > 0) player.currentTime = 0;
    begun.current = true;
    player.play();
  }, [player, running, loop]);

  const quiet = sound === 'off';
  useListening(going && sound === 'on');
  // Playing, the phone has just been told to sound through its ring switch: said again how it should, then heard.
  useEffect(() => {
    if (!going || quiet) {
      player.volume = 0;
      return undefined;
    }
    let live = true;
    void sessionAgain().then(() => {
      if (!live) return;
      player.muted = false;
      player.volume = 1;
    });
    return () => {
      live = false;
    };
  }, [player, going, quiet]);

  const hush = useSteady(() => {
    player.volume = 0;
  });
  useEffect(() => {
    if (!going || quiet) return undefined;
    takeTurn(hush);
    return () => leaveTurn(hush);
  }, [going, quiet, hush]);

  return (
    <View style={[StyleSheet.absoluteFill, !shown && styles.unseen]} pointerEvents="none" {...decorative()}>
      <VideoView
        player={player}
        style={styles.whole}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
        fullscreenOptions={{ enable: false }}
        allowsVideoFrameAnalysis={false}
        // A view of its own window would lie over the words and the corners on Android.
        surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}
        useExoShutter={false}
        onFirstFrameRender={() => setShown(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  unseen: { opacity: 0 },
  // Said as a size: in a browser a video without one is as large as it was recorded.
  whole: { width: '100%', height: '100%' },
});
