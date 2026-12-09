// The Wallyt van's drawing: teal and cream, with a board on the roof. ./Scenery.tsx drives it about
// and ./AlienAntics.tsx draws it being stolen.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { VAN } from './van';

/** Its headlights' beam, ahead of it. */
export const VAN_BEAM = 'M128 48 L170 38 L170 66 Z';
export const VAN_LIGHT = '#fff3c4';

export function VanArt({ w, h, beam = false }: { w: number; h: number; beam?: boolean }) {
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${VAN.w} ${VAN.h}`}>
      {beam ? <Path d={VAN_BEAM} fill={VAN_LIGHT} opacity={0.22} /> : null}
      <Rect x={16} y={9} width={84} height={7} rx={3.5} fill="#f6c453" />
      <Path d="M22 16 V20 M90 16 V20" stroke="#5a3a20" strokeWidth={2} />
      <Path
        d="M8 26 C8 22 12 20 16 20 L100 20 C108 20 114 24 117 31 L123 46 L123 62 C123 65 121 67 118 67 L11 67 C8 67 6 65 6 62 Z"
        fill="#fbf3dc"
      />
      <Path
        d="M6 46 L123 46 L123 62 C123 65 121 67 118 67 L11 67 C8 67 6 65 6 62 Z"
        fill="#0e7369"
      />
      <Path d="M6 44 H123" stroke="#f6c453" strokeWidth={2} />
      <Rect x={16} y={26} width={22} height={14} rx={3} fill="#f6c453" opacity={0.9} />
      <Rect x={44} y={26} width={22} height={14} rx={3} fill="#f6c453" opacity={0.9} />
      <Path d="M88 26 L104 26 C107 26 109 28 110 31 L113 40 L88 40 Z" fill="#1d3a37" />
      <Rect x={117} y={50} width={6} height={6} rx={1.5} fill={VAN_LIGHT} />
      <Rect x={6} y={50} width={4} height={6} rx={1} fill="#ff6b6b" />
      <Circle cx={30} cy={68} r={9} fill="#0b1615" />
      <Circle cx={30} cy={68} r={3.4} fill="#9fc2b9" />
      <Circle cx={102} cy={68} r={9} fill="#0b1615" />
      <Circle cx={102} cy={68} r={3.4} fill="#9fc2b9" />
    </Svg>
  );
}
