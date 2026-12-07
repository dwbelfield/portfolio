import { AMBER, Box, FACE, FAINT, LIGHT, Move, Pulse, STEEL, WHITE, draw } from "./kit";

export const label = "A schematic of a ring hovering above a plinth, opened into a single watching eye with one amber point at its centre.";

/* The ring of Gyges, reversed: a ring that hid its wearer, turned to face the viewer and opened into an eye. The
   ring's wheel turns into place, the lids draw themselves round it, and the whole eye settles above its plinth. */

/** The centre of the eye on screen, and the radii of its rings from the rim inward. */
const C = { x: 200, y: 116 };
const R = { rim: 54, band: 41, mid: 31, inner: 22, pupil: 14 };

const r1 = (n: number) => Math.round(n * 10) / 10;
/** A point at `r` from the centre, `deg` degrees round from the top. */
const at = (r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [r1(C.x + r * Math.cos(a)), r1(C.y + r * Math.sin(a))];
};
/** A straight spoke between two radii. */
function Spoke({ from, to, deg, stroke, width = 1 }: { from: number; to: number; deg: number; stroke: string; width?: number }) {
  const [x1, y1] = at(from, deg);
  const [x2, y2] = at(to, deg);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={width} strokeLinecap="round" />;
}

const every = (step: number, offset = 0) => Array.from({ length: Math.round(360 / step) }, (_, i) => i * step + offset);

export default function RingOfGyges() {
  return (
    <g transform="translate(200 160) scale(1.22) translate(-200 -160)">
      {/* The plinth the ring was lifted from. */}
      <Box x={1.6} y={0.6} z={-1.5} w={2.8} d={2.8} h={0.3} />

      <Move y={-9} o={1}>
        {/* The tie from the eye down to the plinth. */}
        <line x1={C.x} y1={C.y + R.rim + 6} x2={C.x} y2={213} stroke={FAINT} strokeWidth="1" strokeDasharray="2 4" strokeLinecap="round" />

        {/* The brow, behind everything. */}
        <path d="M118,108 C150,44 250,44 282,108" stroke={FAINT} strokeWidth="1.25" strokeLinecap="round" />

        {/* The ring itself, face on: a dark band with graduations round its rim. */}
        <circle cx={C.x} cy={C.y} r={R.rim} fill={FACE.top} stroke={STEEL} strokeWidth="1.25" />
        {every(15).map((d) => (
          <Spoke key={d} from={R.rim + 4} to={R.rim + (d % 45 === 0 ? 10 : 7)} deg={d} stroke={d % 45 === 0 ? STEEL : FAINT} />
        ))}

        {/* The wheel inside the band, which turns into place: three rings and their spokes. */}
        <g className="schem-turn" style={{ "--r": -50, transformBox: "fill-box", transformOrigin: "center" } as React.CSSProperties}>
          <circle cx={C.x} cy={C.y} r={R.band} stroke={LIGHT} strokeWidth="1.25" />
          <circle cx={C.x} cy={C.y} r={R.mid} stroke={STEEL} strokeWidth="1" />
          <circle cx={C.x} cy={C.y} r={R.inner} stroke={STEEL} strokeWidth="1" />
          {every(45, 22.5).map((d) => (
            <Spoke key={d} from={R.pupil} to={R.band} deg={d} stroke={LIGHT} width={1.25} />
          ))}
          {every(15).map((d) => (
            <Spoke key={d} from={R.mid} to={R.band} deg={d} stroke={STEEL} />
          ))}
          {every(20, 10).map((d) => (
            <Spoke key={d} from={R.inner} to={R.mid} deg={d} stroke={STEEL} />
          ))}
        </g>

        {/* The pupil. */}
        <circle cx={C.x} cy={C.y} r={R.pupil} fill="#0c0f12" stroke={STEEL} strokeWidth="1" />

        {/* The lids: the one white part, drawn round the ring. */}
        <path className={draw} pathLength={1} d="M92,116 C140,48 260,48 308,116" stroke={WHITE} strokeWidth="1.75" strokeLinecap="round" />
        <path className={draw} pathLength={1} style={{ "--n": 1 } as React.CSSProperties} d="M308,116 C260,184 140,184 92,116" stroke={WHITE} strokeWidth="1.75" strokeLinecap="round" />

        {/* What it sees with: the one amber mark. */}
        <Pulse t={5} o={0.45}>
          <circle cx={C.x} cy={C.y} r="6.5" fill={AMBER} />
        </Pulse>
      </Move>
    </g>
  );
}
