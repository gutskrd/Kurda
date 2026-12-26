import { memo } from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/**
 * The typewriter over the sheet, traced from the owner's reference in its own units, `MACHINE_WIDE` across the sheet: a
 * gunmetal rod with a collar at each end, a cream capsule riding it with three small lights, and the hammer that
 * stands in the slot on the capsule's top. Each part is drawn apart, since each moves on its own. With the lights out
 * they stand dark against the lamp's light. Decoration only.
 */

export const MACHINE_WIDE = 1080;

/** The capsule, whose middle is the rod's, and the room its shadow takes around it. */
export const CAPSULE = { w: 288, h: 124, shade: 48 } as const;
/** The rod, its collars and how far they stand in from the sheet's sides. */
export const ROD = { h: 58, collar: { w: 45, h: 77, in: 11 }, shade: 40 } as const;
/** The hammer: its head, its stem, and how far its top stands over the rod's middle at rest. */
export const HAMMER = { w: 57, h: 17, stem: 12, up: 134, long: 130 } as const;

const ROD_LIT = [
  [0, '#2e3235'], [0.1, '#343f41'], [0.2, '#434e50'], [0.27, '#727a7d'], [0.35, '#9ea6a9'], [0.41, '#939b9e'],
  [0.48, '#6c7477'], [0.6, '#5e6669'], [0.67, '#4e5659'], [0.75, '#343c3f'], [0.86, '#1a2022'], [1, '#111214'],
] as const;
const ROD_DARK = [[0, '#1b1a1b'], [0.2, '#242525'], [0.35, '#3a3d3e'], [0.5, '#2a2c2d'], [1, '#0f0e0f']] as const;
const COLLAR_LIT = [[0, '#333834'], [0.2, '#464646'], [0.38, '#4b4b4b'], [0.6, '#3d3d3d'], [0.82, '#272727'], [1, '#0b0c07']] as const;
const COLLAR_DARK = [[0, '#141213'], [0.35, '#262424'], [1, '#090808']] as const;

const Fade = ({ id, stops }: { id: string; stops: readonly (readonly [number, string])[] }): React.JSX.Element => (
  <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
    {stops.map(([at, colour]) => (
      <Stop key={at} offset={at} stopColor={colour} />
    ))}
  </LinearGradient>
);

/** The rod across a sheet `width` points wide, its shadow on the paper under it. Its picture begins `collar.h / 2` over its middle. */
export const MachineRod = memo(function MachineRod({ width, unit, lit }: { width: number; unit: number; lit: boolean }): React.JSX.Element | null {
  if (width <= 0) return null;
  const across = width / unit;
  const tall = ROD.collar.h + ROD.shade;
  const top = (ROD.collar.h - ROD.h) / 2;
  const collars = [ROD.collar.in, across - ROD.collar.in - ROD.collar.w];
  return (
    <Svg width={width} height={tall * unit} viewBox={`0 0 ${across} ${tall}`}>
      <Defs>
        <Fade id="hv-rod" stops={lit ? ROD_DARK : ROD_LIT} />
        <Fade id="hv-collar" stops={lit ? COLLAR_DARK : COLLAR_LIT} />
        <LinearGradient id="hv-rod-shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#4b4238" stopOpacity={0.5} />
          <Stop offset="0.4" stopColor="#4b4238" stopOpacity={0.16} />
          <Stop offset="1" stopColor="#4b4238" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {lit ? null : <Rect x={0} y={top + ROD.h - 1} width={across} height={ROD.shade} fill="url(#hv-rod-shade)" />}
      <Rect x={0} y={top} width={across} height={ROD.h} fill="url(#hv-rod)" />
      {collars.map((x) => (
        <Rect key={x} x={x} y={0} width={ROD.collar.w} height={ROD.collar.h} rx={4} fill="url(#hv-collar)" />
      ))}
    </Svg>
  );
});

/** The hammer, its head at the top of the picture. */
export const MachineHammer = memo(function MachineHammer({ unit, lit }: { unit: number; lit: boolean }): React.JSX.Element {
  const { w, h, stem, long } = HAMMER;
  const from = (w - stem) / 2;
  return (
    <Svg width={w * unit} height={long * unit} viewBox={`0 0 ${w} ${long}`}>
      <Defs>
        <Fade id="hv-hammer" stops={lit ? [[0, '#0d0c0c'], [0.4, '#2a2827'], [1, '#050505']] : [[0, '#33373a'], [0.18, '#4a5052'], [0.38, '#8d9598'], [0.55, '#5f676a'], [0.8, '#30373a'], [1, '#15191a']]} />
      </Defs>
      <Rect x={from} y={h - 1} width={stem} height={long - h + 1} fill={lit ? '#141212' : '#cdcfca'} />
      {lit ? null : <Rect x={from + stem - 1.2} y={h - 1} width={1.2} height={long - h + 1} fill="#8f8b84" />}
      <Rect x={0} y={0} width={w} height={h} rx={1} fill="url(#hv-hammer)" />
      {lit ? null : (
        <>
          <Rect x={0} y={1} width={2.6} height={h - 2} fill="#c6c9ca" />
          <Rect x={w - 2.6} y={1} width={2.6} height={h - 2} fill="#c6c9ca" />
        </>
      )}
    </Svg>
  );
});

/** The capsule's lights, from its left: on, off, and one that shows only that it is there. */
const LIGHTS = [42, 74.5, 107.5] as const;
const LIGHT_R = 8;
const LAMPS = { green: '#6fd85a', amber: '#f39a2c', maroon: '#3a0d08', rose: '#b87f7c' } as const;

/**
 * The capsule, drawn with room round it for its shadow. Its first light is green, and amber is laid over it apart
 * (`MachineLight`) while a key is struck; its second is lit too while the lamp is on.
 */
export const MachineCapsule = memo(function MachineCapsule({ unit, lit }: { unit: number; lit: boolean }): React.JSX.Element {
  const { w, h, shade } = CAPSULE;
  const [wide, tall] = [w + shade * 2, h + shade * 2];
  const r = h / 2;
  const [x, y] = [shade, shade];
  const mid = y + r;
  const slot = { w: 61, h: 11 };
  const slotX = x + (w - slot.w) / 2;
  return (
    <Svg width={wide * unit} height={tall * unit} viewBox={`0 0 ${wide} ${tall}`}>
      <Defs>
        <Fade id="hv-capsule" stops={lit ? [[0, '#4a423d'], [0.12, '#3b3330'], [0.7, '#332c2a'], [1, '#241f1e']] : [[0, '#e6e1d9'], [0.1, '#efe9e2'], [0.3, '#ece7e1'], [0.72, '#e9e4dd'], [0.86, '#e0dacf'], [0.95, '#d0c8ba'], [1, '#b5ac9c']]} />
        <LinearGradient id="hv-capsule-side" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#8f8472" stopOpacity={0.34} />
          <Stop offset="0.08" stopColor="#8f8472" stopOpacity={0} />
          <Stop offset="0.91" stopColor="#8f8472" stopOpacity={0} />
          <Stop offset="1" stopColor="#8f8472" stopOpacity={0.42} />
        </LinearGradient>
        <LinearGradient id="hv-capsule-shine" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#fff8f2" stopOpacity={0} />
          <Stop offset="0.16" stopColor="#fff8f2" stopOpacity={0.95} />
          <Stop offset="0.86" stopColor="#fff8f2" stopOpacity={0.9} />
          <Stop offset="1" stopColor="#fff8f2" stopOpacity={0} />
        </LinearGradient>
        <Fade id="hv-slot" stops={lit ? [[0, '#090807'], [1, '#1d1918']] : [[0, '#17110d'], [0.35, '#3b352e'], [1, '#6a655b']]} />
      </Defs>
      {/* Its shadow on the paper, softer the further it falls. */}
      {lit
        ? null
        : SHADOWS.map(({ grow, down, share }) => (
            <Rect key={grow} x={x - grow} y={y - grow + down} width={w + grow * 2} height={h + grow * 2} rx={r + grow} fill="#4b4238" fillOpacity={share} />
          ))}
      <Rect x={x} y={y} width={w} height={h} rx={r} fill="url(#hv-capsule)" />
      {lit ? null : (
        <>
          <Rect x={x} y={y} width={w} height={h} rx={r} fill="url(#hv-capsule-side)" />
          <Path d={`M${x + 21} ${y + 52}Q${x + 27} ${y + 24} ${x + 62} ${y + 23}H${x + 242}`} stroke="url(#hv-capsule-shine)" strokeWidth={7} strokeOpacity={0.4} strokeLinecap="round" fill="none" />
          <Path d={`M${x + 21} ${y + 52}Q${x + 27} ${y + 24} ${x + 62} ${y + 23}H${x + 242}`} stroke="url(#hv-capsule-shine)" strokeWidth={3} strokeOpacity={0.7} strokeLinecap="round" fill="none" />
        </>
      )}
      <Path d={`M${slotX} ${y}H${slotX + slot.w}V${y + slot.h - 4}Q${slotX + slot.w} ${y + slot.h} ${slotX + slot.w - 4} ${y + slot.h}H${slotX + 4}Q${slotX} ${y + slot.h} ${slotX} ${y + slot.h - 4}Z`} fill="url(#hv-slot)" />
      <Circle cx={x + LIGHTS[0]} cy={mid} r={LIGHT_R + 0.8} fill={lit ? '#2c4a26' : '#5c7a50'} />
      <Circle cx={x + LIGHTS[0]} cy={mid} r={LIGHT_R - 1} fill={LAMPS.green} />
      <Circle cx={x + LIGHTS[1]} cy={mid} r={LIGHT_R} fill={lit ? LAMPS.amber : LAMPS.maroon} />
      <Circle cx={x + LIGHTS[2]} cy={mid} r={LIGHT_R} fill={lit ? '#57403e' : LAMPS.rose} />
      {lit ? null : <Path d={`M${x + LIGHTS[2] - 6.6} ${mid - 2}A7 7 0 0 1 ${x + LIGHTS[2] + 6.6} ${mid - 2}`} stroke="#8d5a58" strokeWidth={2} strokeOpacity={0.6} fill="none" />}
    </Svg>
  );
});

/** The layers of the capsule's shadow, too many and too faint to be told apart: how much each grows, how far down it falls, and how strong it is. */
const SHADOWS = Array.from({ length: 15 }, (_, i) => {
  const near = i / 14;
  return { grow: 26 * (1 - near) - 4, down: 20 - 15 * near, share: 0.012 + 0.05 * near ** 2 };
});

/** The amber laid over the capsule's first light, a square box around its middle. */
export const MachineLight = memo(function MachineLight({ unit }: { unit: number }): React.JSX.Element {
  const size = LIGHT_R * 2 + 4;
  return (
    <Svg width={size * unit} height={size * unit} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={size / 2} cy={size / 2} r={LIGHT_R + 0.8} fill="#8a5a1c" />
      <Circle cx={size / 2} cy={size / 2} r={LIGHT_R - 1} fill={LAMPS.amber} />
    </Svg>
  );
});
export const LIGHT_PLACE = { x: CAPSULE.shade + LIGHTS[0] - LIGHT_R - 2, y: CAPSULE.shade + CAPSULE.h / 2 - LIGHT_R - 2 } as const;

