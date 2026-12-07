import { AMBER, Box, FACE, FAINT, Flat, LIGHT, STEEL, WHITE, Move, Seg, type P } from "./kit";

export const label =
  "A schematic of the Ring of Gyges reversed: a shepherd with a crook stands on a plinth inside a room of glass panes, watched by a single open eye that hangs above him, the ring become a panopticon.";

/*
 * Plato's shepherd, Gyges, in a room of glass. The loop starts with the ring at his hand and the shepherd nearly
 * invisible. The ring rises and fades, and where it goes an eye opens: Bentham's watchman, looking down at him along
 * faint lines of sight. As the eye opens he comes into full view. The ring that hid him has become the thing that
 * sees him. The resting drawing is that second picture: no ring, the eye open, the shepherd seen.
 */

const r1 = (n: number) => Math.round(n * 10) / 10;
const pts = (p: P[]) => p.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

/** Where his feet stand (the middle of the plinth's top) and how tall he is, in the 400 by 320 frame. */
const FEET: P = [200, 202.6];
const TALL = 138;
/** A point in his own space: out from his centre line and up from his soles, in fractions of his height. */
const at = (x: number, y: number): P => [r1(FEET[0] + x * TALL), r1(FEET[1] - y * TALL)];

/** A smooth line through points (a Catmull-Rom curve, sampled). `closed` joins the last point back to the first. */
function smooth(p: P[], closed = false, steps = 8): P[] {
  const n = p.length;
  const get = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  const out: P[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(p[n - 1]);
  return out;
}
const shape = (p: [number, number][]) => pts(smooth(p.map(([x, y]) => at(x, y)), true));

/** The tunic, a knee-length chiton: round shoulders, gathered at the belt, flaring to a hem that swings a little. */
const TUNIC = shape([
  [-0.03, 0.845],
  [-0.085, 0.83],
  [-0.112, 0.79],
  [-0.1, 0.7],
  [-0.075, 0.6],
  [-0.068, 0.52],
  [-0.1, 0.4],
  [-0.13, 0.27],
  [-0.06, 0.25],
  [0.02, 0.262],
  [0.13, 0.25],
  [0.1, 0.4],
  [0.068, 0.52],
  [0.075, 0.6],
  [0.1, 0.7],
  [0.112, 0.79],
  [0.085, 0.83],
  [0.03, 0.845],
]);
/** The cloak over his left shoulder, falling across his chest to the belt. */
const CLOAK = smooth([at(-0.1, 0.81), at(-0.03, 0.72), at(0.04, 0.6), at(0.068, 0.52)]);
/** Arms and legs as tapering limbs. */
const ARM_L = shape([[-0.1, 0.8], [-0.13, 0.7], [-0.17, 0.62], [-0.2, 0.575], [-0.185, 0.565], [-0.15, 0.61], [-0.105, 0.69], [-0.09, 0.74]]);
const ARM_R = shape([[0.1, 0.8], [0.15, 0.71], [0.2, 0.64], [0.27, 0.61], [0.275, 0.595], [0.2, 0.615], [0.135, 0.68], [0.09, 0.74]]);
const LEG_L = shape([[-0.075, 0.26], [-0.07, 0.15], [-0.065, 0.04], [-0.085, 0.004], [-0.03, 0.004], [-0.035, 0.04], [-0.03, 0.15], [-0.02, 0.26]]);
const LEG_R = shape([[0.02, 0.26], [0.03, 0.15], [0.035, 0.04], [0.03, 0.004], [0.085, 0.004], [0.065, 0.04], [0.07, 0.15], [0.075, 0.26]]);

/** The ring standing on its edge, a little turned: a thin gold band and the raised setting on top. */
function Ring({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g strokeLinejoin="round">
      <ellipse cx={cx + 2.5} cy={cy} rx={10} ry={12.5} stroke={STEEL} strokeWidth="1.25" />
      <ellipse cx={cx} cy={cy} rx={10} ry={12.5} stroke={WHITE} strokeWidth="1.5" />
      <ellipse cx={cx + 0.6} cy={cy + 0.6} rx={8} ry={10.4} stroke={LIGHT} strokeWidth="1" />
      <path d={`M ${cx - 5} ${cy - 11} L ${cx - 3.5} ${cy - 17} L ${cx + 3.5} ${cy - 17} L ${cx + 5} ${cy - 11}`} fill={FACE.top} stroke={WHITE} strokeWidth="1.25" />
      <circle cx={cx} cy={cy - 18} r={2.6} fill={LIGHT} />
    </g>
  );
}

/** Where the eye hangs: above and to the right of him, looking down. */
const EYE: P = [296, 58];
/** Where the ring is held at the start of the loop: at his open hand. */
const HAND: P = [258, 132];

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/** The watchman's eye: an almond, the iris in rings, and the pupil, the one amber mark. */
function Eye() {
  const [x, y] = EYE;
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d={`M ${x - 30} ${y} Q ${x} ${y - 24} ${x + 30} ${y} Q ${x} ${y + 24} ${x - 30} ${y} Z`} fill={FACE.top} stroke={LIGHT} strokeWidth="1.5" />
      <circle cx={x} cy={y} r={10} stroke={STEEL} strokeWidth="1.25" fill={FACE.right} />
      <circle cx={x} cy={y} r={6.5} stroke={FAINT} strokeWidth="1" />
      <circle cx={x} cy={y} r={3.4} fill={AMBER} />
      {/* The lids' creases. */}
      <path d={`M ${x - 24} ${y - 9} Q ${x} ${y - 27} ${x + 24} ${y - 9}`} stroke={FAINT} strokeWidth="1" fill="none" />
    </g>
  );
}

export default function RingOfGyges() {
  const head = at(0, 0.92);
  const crookTop = at(-0.2, 0.99);
  const crookFoot = at(-0.195, 0);
  return (
    <>
      {/* The glass: two tall panes behind him, meeting at the back corner, with faint reflections. */}
      <Flat points={[[1.3, 0.9, -0.6], [1.3, 3.1, -0.6], [1.3, 3.1, 2.9], [1.3, 0.9, 2.9]]} stroke={FAINT} />
      <Flat points={[[1.3, 0.9, -0.6], [4.7, 0.9, -0.6], [4.7, 0.9, 2.9], [1.3, 0.9, 2.9]]} stroke={FAINT} />
      <g strokeDasharray="2 5">
        <Seg a={[1.3, 1.5, 0.2]} b={[1.3, 2.4, 1.9]} />
        <Seg a={[1.3, 2.1, 0]} b={[1.3, 2.8, 1.3]} />
        <Seg a={[2.4, 0.9, 0.4]} b={[3.6, 0.9, 2.1]} />
        <Seg a={[3.4, 0.9, 0.1]} b={[4.3, 0.9, 1.5]} />
      </g>

      {/* The plinth. */}
      <Box x={1.3} y={0.9} z={-1.1} w={3.4} d={2.2} h={0.5} />

      {/* The shepherd, faint while he wears the ring, in full view once it is off: the one white part. */}
      <Move o={0.14}>
        {/* The crook, held in his left hand. */}
        <g stroke={LIGHT} strokeWidth="1.5" strokeLinecap="round" fill="none">
          <line x1={crookTop[0] + 6} y1={crookTop[1] + 8} x2={crookFoot[0]} y2={crookFoot[1]} />
          <path d={`M ${crookTop[0] + 6} ${crookTop[1] + 8} C ${crookTop[0] + 6} ${crookTop[1] - 6}, ${crookTop[0] - 10} ${crookTop[1] - 6}, ${crookTop[0] - 8} ${crookTop[1] + 4}`} />
        </g>
        <g stroke={WHITE} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill={FACE.left}>
          <polygon points={LEG_L} />
          <polygon points={LEG_R} />
          <polygon points={ARM_L} />
          <polygon points={ARM_R} />
          <polygon points={TUNIC} />
          <line x1={head[0] - 3} y1={head[1] + 9} x2={head[0] - 3} y2={head[1] + 15} />
          <line x1={head[0] + 3} y1={head[1] + 9} x2={head[0] + 3} y2={head[1] + 15} />
          <ellipse cx={head[0]} cy={head[1]} rx={r1(0.055 * TALL)} ry={r1(0.07 * TALL)} fill={FACE.top} />
        </g>
        {/* The cloak, the belt and the fall of the tunic. */}
        <g stroke={STEEL} strokeWidth="1" strokeLinecap="round" fill="none">
          <polyline points={pts(CLOAK)} />
          <line x1={at(-0.068, 0.52)[0]} y1={at(-0.068, 0.52)[1]} x2={at(0.068, 0.52)[0]} y2={at(0.068, 0.52)[1]} />
          <polyline points={pts(smooth([at(-0.02, 0.5), at(-0.04, 0.38), at(-0.06, 0.27)]))} />
          <polyline points={pts(smooth([at(0.025, 0.5), at(0.045, 0.38), at(0.07, 0.26)]))} />
        </g>
      </Move>

      {/* The eye, opening above him, with its lines of sight to his head and his feet. */}
      <Move o={0}>
        <g strokeDasharray="2 5">
          <line x1={EYE[0] - 8} y1={EYE[1] + 10} x2={head[0] + 10} y2={head[1]} stroke={FAINT} strokeWidth="1" strokeLinecap="round" />
          <line x1={EYE[0]} y1={EYE[1] + 12} x2={FEET[0] + 12} y2={FEET[1] - 4} stroke={FAINT} strokeWidth="1" strokeLinecap="round" />
        </g>
        <g className="schem-turn" style={{ "--r": 0, "--sx": 1, "--sy": 0.06, transformBox: "view-box", transformOrigin: `${EYE[0]}px ${EYE[1]}px` } as Vars}>
          <Eye />
        </g>
      </Move>

      {/* The ring: at his hand to begin with, then up to where the eye opens, fading as it goes. Hidden at rest. */}
      <g className="schem-out" style={{ opacity: 0, "--x": EYE[0] - HAND[0], "--y": EYE[1] - HAND[1] } as Vars}>
        <Ring cx={HAND[0]} cy={HAND[1]} />
      </g>
    </>
  );
}
