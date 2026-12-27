import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { display } from '../theme/fonts';
import { Text } from '../theme/Text';
import { COUNTER_FACES } from './counterTones';

/**
 * A player's own piece in a game on one phone, where nobody has a picture: a round counter in the seat's colour with
 * the first letter of the name, or the seat's number while it has none. It stands wherever that player is meant.
 */

/** What is written on a counter: a name's first letter, or the number a name like "Player 3" ends in. */
export function counterMark(name: string): string {
  const said = name.trim();
  const number = /(\p{Nd}+)$/u.exec(said)?.[1];
  return number ?? ([...said][0] ?? '').toLocaleUpperCase();
}

export function Counter({ seat, name, size, dim = false }: { seat: number; name: string; size: number; dim?: boolean }): React.JSX.Element {
  const { face, lip } = COUNTER_FACES[seat % COUNTER_FACES.length]!;
  const mark = counterMark(name);
  return (
    <View style={[styles.lip, { width: size, height: size, borderRadius: size / 2, backgroundColor: lip, opacity: dim ? 0.4 : 1 }]} aria-hidden>
      <View style={[styles.face, { height: size - Math.max(2, Math.round(size * LIP)), borderRadius: size / 2, backgroundColor: face }]}>
        <View style={[styles.ring, { inset: Math.round(size * 0.08), borderWidth: Math.max(1, Math.round(size * 0.03)), borderRadius: size / 2 }]} />
        <Text allowFontScaling={false} style={[display(size * (mark.length > 1 ? 0.36 : 0.44)), styles.mark]}>
          {mark}
        </Text>
      </View>
    </View>
  );
}

/** Every player's counter round a table, with something in its middle. */
export function RoundTable({ names, size, children }: { names: readonly string[]; size: number; children?: ReactNode }): React.JSX.Element {
  const each = Math.round(size * (names.length > 7 ? 0.17 : 0.2));
  const reach = (size - each) / 2;
  return (
    <View style={[styles.table, { width: size, height: size }]} aria-hidden>
      {children}
      {names.map((name, seat) => {
        const angle = (seat / names.length) * 2 * Math.PI - Math.PI / 2;
        return (
          <View key={seat} style={[styles.at, { left: reach + Math.cos(angle) * reach, top: reach + Math.sin(angle) * reach }]}>
            <Counter seat={seat} name={name} size={each} />
          </View>
        );
      })}
    </View>
  );
}

/** How much of a counter its edge shows. */
const LIP = 0.07;

const styles = StyleSheet.create({
  lip: { justifyContent: 'flex-start' },
  face: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderColor: 'rgba(255,255,255,0.34)' },
  mark: { color: '#ffffff', textAlign: 'center' },
  table: { alignItems: 'center', justifyContent: 'center' },
  at: { position: 'absolute' },
});
