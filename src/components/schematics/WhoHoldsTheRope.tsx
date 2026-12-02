import { AMBER, Box, FACE, FAINT, LIGHT, STEEL, WHITE, type P } from "./kit";

export const label =
  "A schematic of a winged figure on a plinth, arms raised and wings spread, with a dashed rope tying one ankle to the plinth, and a small sun high to the right.";

/*
 * Daedalus' living statue, drawn face-on: a figure in a lunge on a plinth, a rope from one ankle down to the
 * stone. The loop starts with the arms lowered and the wings folded, then lifts the arms and spreads the wings.
 * The resting drawing is the raised pose.
 */

/** The figure is laid out at full size about its feet, then drawn at this scale so the wingtips stay in frame. */
const FEET: P = [200, 231];
const K = 0.84;
const at = ([x, y]: P): P => [Math.round((FEET[0] + (x - FEET[0]) * K) * 10) / 10, Math.round((FEET[1] + (y - FEET[1]) * K) * 10) / 10];
const line = (...p: P[]) => p.map((q) => at(q).join(",")).join(" ");
/** Mirror a point across the figure's centre line. */
const flip = ([x, y]: P): P => [400 - x, y];

/** The left side, at full size. The right side is its mirror. */
const SHOULDER: P = [184, 121];
const ARM: P[] = [SHOULDER, [171, 92], [165, 60]];
const HIP: P = [193, 166];
const LEG: P[] = [HIP, [174, 196], [158, 231]];
const LEG_R: P[] = [[207, 166], [229, 192], [242, 231]];

/** Feathers along the arm: a base on the arm, an angle (degrees, screen space) and a length. */
function feathers(): { base: P; tip: P }[] {
  const out: { base: P; tip: P }[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    // Walk the arm: the first half is shoulder to elbow, the second elbow to hand.
    const [a, b, u] = t < 0.5 ? [ARM[0], ARM[1], t * 2] : [ARM[1], ARM[2], (t - 0.5) * 2];
    const base: P = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    const angle = ((150 + 98 * t) * Math.PI) / 180;
    const length = 44 + 46 * t;
    out.push({ base, tip: [base[0] + Math.cos(angle) * length, base[1] + Math.sin(angle) * length] });
  }
  return out;
}
const FEATHERS = feathers();

/** One wing and the arm it is strapped to, turned about the shoulder. `side` is -1 for the left, 1 for the right. */
function Wing({ side }: { side: -1 | 1 }) {
  const m = (p: P) => (side === -1 ? p : flip(p));
  const [ox, oy] = at(m(SHOULDER));
  const outline = [m(SHOULDER), ...FEATHERS.map((f) => m(f.tip)), m(ARM[2])];
  const origin = { transformBox: "view-box", transformOrigin: `${ox}px ${oy}px` };
  return (
    // The arm swings out and up about the shoulder; the wing, inside it, also opens from folded to full size.
    <g className="schem-turn" style={{ "--r": side * 150, ...origin } as React.CSSProperties}>
      <g className="schem-turn" style={{ "--r": 0, "--s": 0.55, ...origin } as React.CSSProperties}>
        <polygon points={line(...outline)} fill={FACE.right} stroke={STEEL} strokeWidth="1.25" strokeLinejoin="round" />
        {FEATHERS.slice(0, -1).map((f, i) => (
          <polyline key={i} points={line(m(f.base), m(f.tip))} stroke={FAINT} strokeWidth="1" strokeLinecap="round" />
        ))}
      </g>
      <polyline points={line(...ARM.map(m))} stroke={WHITE} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>
  );
}

export default function WhoHoldsTheRope() {
  const [hx, hy] = at([200, 103]);
  const ankle = at(LEG[2]);
  return (
    <>
      {/* The plinth. */}
      <Box x={1.4} y={0.4} z={-2.4} w={3.2} d={3.2} h={0.55} />

      {/* The wings behind the body. */}
      <Wing side={-1} />
      <Wing side={1} />

      {/* The body: legs in a lunge, torso, head. The one white part. */}
      <g stroke={WHITE} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <polyline points={line(...LEG)} />
        <polyline points={line(...LEG_R)} />
      </g>
      <polygon points={line(SHOULDER, flip(SHOULDER), [207, 166], HIP)} fill={FACE.left} stroke={WHITE} strokeWidth="1.5" strokeLinejoin="round" />
      <polyline points={line([200, 121], [200, 113])} stroke={WHITE} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={hx} cy={hy} r={8} fill={FACE.top} stroke={WHITE} strokeWidth="1.5" />

      {/* The rope: one ankle tied down to the stone. */}
      <path d={`M${ankle[0]},${ankle[1]} Q${ankle[0] - 4},${ankle[1] + 22} ${ankle[0] + 20},${ankle[1] + 24}`} stroke={LIGHT} strokeWidth="1.25" strokeDasharray="2 3" strokeLinecap="round" fill="none" />
      <ellipse cx={ankle[0] + 23} cy={ankle[1] + 24} rx="3.5" ry="2.2" fill="none" stroke={STEEL} strokeWidth="1.25" />

      {/* The sun, too close: the one amber mark. */}
      <circle cx="322" cy="46" r="6" fill={AMBER} />

      {/* Three faint stars. */}
      {(
        [
          [84, 66],
          [62, 150],
          [340, 128],
        ] as P[]
      ).map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill={FAINT} />
      ))}
    </>
  );
}
