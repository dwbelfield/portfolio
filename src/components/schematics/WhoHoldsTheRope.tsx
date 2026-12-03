import { AMBER, FACE, FAINT, LIGHT, STEEL, WHITE, type P } from "./kit";

export const label =
  "A schematic after Leonardo’s Vitruvian Man: a standing figure inside a circle and a square, arms spread, with a ribbed wing strapped along each arm, as in the myth of Daedalus.";

/*
 * Leonardo's Vitruvian Man, given the wings Daedalus built. The proportions are Leonardo's: the square is as wide
 * as the man is tall, the circle is centred on the navel and touches the soles, the knee is a quarter of the way
 * up, and the raised hands meet the circle level with the top of the head. Each wing is a spar along the arm with
 * ribs fanning from it, strapped at the upper arm and the wrist.
 *
 * The loop starts with the arms lowered and the wings folded against them. The arms lift and the wings open,
 * hold, and fold again. The resting drawing is the spread pose.
 */

/** The man's height, the centre line and the line his soles stand on, in the 400 by 320 frame. */
const TALL = 190;
const CX = 200;
const SOLES = 276;

const r1 = (n: number) => Math.round(n * 10) / 10;
/** A point given in fractions of his height: out from the centre line, and up from the soles. */
const at = (x: number, y: number): P => [r1(CX + x * TALL), r1(SOLES - y * TALL)];
const mirror = ([x, y]: P): P => [r1(2 * CX - x), y];
const pts = (p: P[]) => p.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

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

/* ---- The body, as its right half in fractions of his height. The left half is the mirror. ---- */

/** Jaw, down the neck and out along the shoulder, to where the arm begins. */
const NECK: [number, number][] = [
  [0.026, 0.88],
  [0.028, 0.856],
  [0.05, 0.838],
  [0.085, 0.83],
  [0.104, 0.829],
];
/** From the armpit down the ribs, waist and hip, down the outside of the leg, round the foot and up the inside to the crotch. */
const SIDE: [number, number][] = [
  [0.097, 0.783],
  [0.099, 0.745],
  [0.092, 0.69],
  [0.08, 0.63],
  [0.084, 0.585],
  [0.094, 0.535],
  [0.098, 0.48],
  [0.093, 0.4],
  [0.079, 0.32],
  [0.071, 0.275],
  [0.072, 0.24],
  [0.077, 0.19],
  [0.068, 0.12],
  [0.05, 0.055],
  [0.049, 0.034],
  [0.066, 0.012],
  [0.06, 0],
  [0.014, 0],
  [0.02, 0.036],
  [0.018, 0.062],
  [0.023, 0.13],
  [0.031, 0.2],
  [0.028, 0.255],
  [0.025, 0.29],
  [0.021, 0.36],
  [0.012, 0.44],
  [0, 0.487],
];
const neck = smooth(NECK.map(([x, y]) => at(x, y)));
const side = smooth(SIDE.map(([x, y]) => at(x, y)));
/** The whole silhouette, for the fill that hides whatever passes behind him. */
const silhouette = [...neck, ...side, ...side.map(mirror).reverse(), ...neck.map(mirror).reverse()];

/** Lines inside the outline: collarbone, chest, the fold of the hip, the knee. Each is mirrored. */
const MARKS: [number, number][][] = [
  [
    [0.012, 0.843],
    [0.05, 0.836],
    [0.09, 0.827],
  ],
  [
    [0.006, 0.772],
    [0.048, 0.753],
    [0.092, 0.782],
  ],
  [
    [0.08, 0.568],
    [0.046, 0.522],
    [0.005, 0.492],
  ],
  [
    [0.031, 0.29],
    [0.049, 0.279],
    [0.067, 0.29],
  ],
  [
    [0.034, 0.262],
    [0.049, 0.256],
    [0.064, 0.262],
  ],
];

/** The leg alone, from the hip round the foot to the crotch, for the faint second stance. */
const LEG = SIDE.slice(5);
const HIP = at(0.05, 0.5);
/** Leonardo's second stance sets the feet apart until they reach the circle. */
const STANCE = 23;

/* ---- The arm and its wing, drawn lying along +x from the shoulder, in screen units. ---- */

const SHOULDER = at(0.112, 0.806);
/** How far the spread arm is raised above level: the hand meets the circle at the height of the crown. */
const RAISED = 29.4;
/** How far below level the arm hangs at the start of the loop. */
const LOWERED = 66;

const u = (x: number, y: number): P => [r1(x * TALL), r1(y * TALL)];
const arm = smooth(
  [
    u(-0.004, -0.024),
    u(0.03, -0.03),
    u(0.07, -0.027),
    u(0.12, -0.021),
    u(0.16, -0.02),
    u(0.2, -0.023),
    u(0.25, -0.016),
    u(0.29, -0.012),
    u(0.32, -0.016),
    u(0.36, -0.012),
    u(0.392, -0.003),
    u(0.39, 0.006),
    u(0.36, 0.012),
    u(0.325, 0.021),
    u(0.295, 0.013),
    u(0.25, 0.017),
    u(0.2, 0.024),
    u(0.16, 0.02),
    u(0.11, 0.025),
    u(0.05, 0.027),
    u(-0.004, 0.024),
    u(-0.022, 0),
  ],
  true,
);

/** The spar: along the top of the arm and on past the hand to the wingtip. */
const SPAR: P[] = [
  [-2, -8],
  [40, -9.5],
  [80, -9],
  [112, -5],
  [136, 2],
  [148, 12],
];
/** The ribs: where each leaves the arm, and where it ends on the trailing edge. */
const RIBS: { base: P; tip: P }[] = [
  { base: [4, 3], tip: [-4, 74] },
  { base: [20, 3], tip: [24, 90] },
  { base: [38, 3], tip: [56, 99] },
  { base: [56, 2], tip: [88, 98] },
  { base: [70, 1], tip: [116, 87] },
  { base: [78, 0], tip: [136, 66] },
  { base: [84, -3], tip: [147, 40] },
];
const TIP: P = SPAR[SPAR.length - 1];

/** The trailing edge: from the wingtip back to the body, scalloped between the rib ends like stretched cloth. */
function trailing(): P[] {
  const ends = [TIP, ...RIBS.map((r) => r.tip).reverse()];
  const out: P[] = [];
  for (let i = 0; i < ends.length - 1; i++) {
    const [a, b] = [ends[i], ends[i + 1]];
    // The cloth pulls in toward the arm between two ribs.
    const c: P = [(a[0] + b[0]) / 2 + (45 - (a[0] + b[0]) / 2) * 0.17, ((a[1] + b[1]) / 2) * 0.83];
    for (let j = 0; j < 6; j++) {
      const t = j / 6;
      out.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]]);
    }
  }
  out.push(ends[ends.length - 1]);
  return out;
}
const spar = smooth(SPAR);
const cloth = [...spar, ...trailing(), [-6, 10] as P];
/** A cord through the ribs, two thirds of the way along each. */
const cord = smooth(RIBS.map((r) => [r.base[0] + (r.tip[0] - r.base[0]) * 0.62, r.base[1] + (r.tip[1] - r.base[1]) * 0.62] as P));

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
/** Turn and fold about the shoulder, which is the origin of the arm's own space. */
const ABOUT: React.CSSProperties = { transformBox: "view-box", transformOrigin: "0px 0px" };

/** One arm with its wing. `side` is 1 for the arm on the right of the drawing, -1 for its mirror. */
function Arm({ side }: { side: -1 | 1 }) {
  const [sx, sy] = side === 1 ? SHOULDER : mirror(SHOULDER);
  return (
    <g transform={`translate(${sx} ${sy}) scale(${side} 1) rotate(${-RAISED})`}>
      {/* The arm swings up from where it hangs; the wing, inside it, also opens out from the arm. */}
      <g className="schem-turn" style={{ "--r": RAISED + LOWERED, ...ABOUT } as Vars}>
        {/* Custom properties inherit, so the fold has to say that it does not turn as well. */}
        <g className="schem-turn" style={{ "--r": 0, "--sx": 0.76, "--sy": 0.26, ...ABOUT } as Vars}>
          <polygon points={pts(cloth)} fill={FACE.right} stroke={STEEL} strokeWidth="1.25" strokeLinejoin="round" />
          {RIBS.map((r) => (
            <line key={r.base[0]} x1={r.base[0]} y1={r.base[1]} x2={r.tip[0]} y2={r.tip[1]} stroke={STEEL} strokeWidth="0.9" strokeLinecap="round" />
          ))}
          <polyline points={pts(cord)} stroke={FAINT} strokeWidth="1" />
          <polyline points={pts(spar)} stroke={LIGHT} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <polygon points={pts(arm)} fill={FACE.left} stroke={WHITE} strokeWidth="1.5" strokeLinejoin="round" />
        {/* The straps that hold the wing to the arm. */}
        {[24, 52].map((x) => (
          <line key={x} x1={x} y1={-8.5} x2={x} y2={5.5} stroke={LIGHT} strokeWidth="1.5" strokeLinecap="round" />
        ))}
      </g>
    </g>
  );
}

export default function WhoHoldsTheRope() {
  const navel = at(0, 0.604);
  const radius = r1(0.604 * TALL);
  const [left, top] = at(-0.5, 1);
  const head = at(0, 0.939);
  const leg = pts(smooth(LEG.map(([x, y]) => at(x, y))));
  return (
    <>
      {/* Leonardo's square and circle, and the measure beneath them, marked off in eighths of his height. */}
      <g stroke={STEEL} strokeWidth="1">
        <rect x={left} y={top} width={TALL} height={TALL} />
        <circle cx={navel[0]} cy={navel[1]} r={radius} />
      </g>
      <g stroke={FAINT} strokeWidth="1" strokeLinecap="round">
        <line x1={left} y1={SOLES + 11} x2={left + TALL} y2={SOLES + 11} />
        {Array.from({ length: 9 }, (_, i) => (
          <line key={i} x1={r1(left + (TALL * i) / 8)} y1={SOLES + 8} x2={r1(left + (TALL * i) / 8)} y2={SOLES + 14} />
        ))}
        {/* The centre line, and the level of the outstretched arms. */}
        <line x1={CX} y1={top - 8} x2={CX} y2={SOLES} strokeDasharray="2 4" />
        <line x1={left} y1={SHOULDER[1]} x2={left + TALL} y2={SHOULDER[1]} strokeDasharray="2 4" />
      </g>

      {/* The second stance, faint: feet apart, out to the circle. */}
      <g stroke={FAINT} strokeWidth="1" strokeLinejoin="round">
        <polyline points={leg} transform={`rotate(${-STANCE} ${HIP[0]} ${HIP[1]})`} />
        <polyline points={leg} transform={`translate(${2 * CX} 0) scale(-1 1) rotate(${-STANCE} ${HIP[0]} ${HIP[1]})`} />
      </g>

      {/* The arms and wings pass behind the body. */}
      <Arm side={-1} />
      <Arm side={1} />

      {/* The man: the one white part. */}
      <polygon points={pts(silhouette)} fill={FACE.left} />
      <g stroke={WHITE} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points={pts(neck)} />
        <polyline points={pts(neck.map(mirror))} />
        <polyline points={pts(side)} />
        <polyline points={pts(side.map(mirror))} />
        <ellipse cx={head[0]} cy={head[1]} rx={r1(0.047 * TALL)} ry={r1(0.062 * TALL)} fill={FACE.top} />
      </g>
      <g stroke={STEEL} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
        {MARKS.map((m, i) => {
          const line = smooth(m.map(([x, y]) => at(x, y)));
          return (
            <g key={i}>
              <polyline points={pts(line)} />
              <polyline points={pts(line.map(mirror))} />
            </g>
          );
        })}
        {/* The line of the breastbone, down to the navel. */}
        <line x1={CX} y1={at(0, 0.77)[1]} x2={CX} y2={at(0, 0.622)[1]} />
        {/* The level of the eyes. */}
        <line x1={r1(head[0] - 0.04 * TALL)} y1={head[1]} x2={r1(head[0] + 0.04 * TALL)} y2={head[1]} />
      </g>

      {/* The navel, the centre of the circle: the one amber mark. */}
      <circle cx={navel[0]} cy={navel[1]} r="2.6" fill={AMBER} />
    </>
  );
}
