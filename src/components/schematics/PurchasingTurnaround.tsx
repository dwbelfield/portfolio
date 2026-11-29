import { Disc, Move, AMBER, FACE, FAINT, LIGHT, STEEL, WHITE, iso, pts, type P } from "./kit";

export const label = "A schematic of a desk globe on its stand: a parcel takes the short direct line between two points, beside the long dashed way round.";

/* The globe: a tilted sphere in a half-ring bracket on a round foot, with two routes between the same two points. */

type V = [number, number, number];

/** Centre of the globe, its radius and the radius of the bracket ring, in world units. */
const C: V = [3, 2, 2];
const R = 2.6;
const RING = 3.05;
/** The foot: a short cylinder under the globe. */
const FOOT = { r: 1.4, z0: -1.92, z1: -1.64 };
/** A sphere of world radius 1 draws as a circle of this many screen units. */
const PX = 31.82;
/** Shift that centres the whole drawing in the frame. */
const SHIFT: P = [8, 2.5];

const rad = (deg: number) => (deg * Math.PI) / 180;
const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const mix = (parts: [number, V][]): V => parts.reduce<V>((sum, [s, v]) => add(sum, v, s), [0, 0, 0]);
/** Screen place of a point given relative to the globe centre, rounded so server and client agree. */
const at = (v: V): P => {
  const [x, y] = iso(C[0] + v[0], C[1] + v[1], C[2] + v[2]);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
};

/* The globe's own frame. ACROSS and UP span the plane of the bracket, NEAR points at the viewer along the floor. */
const ACROSS: V = [Math.SQRT1_2, -Math.SQRT1_2, 0];
const NEAR: V = [Math.SQRT1_2, Math.SQRT1_2, 0];
const UP: V = [0, 0, 1];
/** The axis leans toward the bracket, the way a desk globe sits. */
const TILT = rad(20);
const AXIS = mix([
  [Math.cos(TILT), UP],
  [-Math.sin(TILT), ACROSS],
]);
const SIDE = mix([
  [Math.cos(TILT), ACROSS],
  [Math.sin(TILT), UP],
]);

/** A point on the globe by latitude and longitude in degrees, relative to the centre. */
const geo = (lat: number, lon: number, r = R): V => {
  const px = Math.cos(rad(lat)) * Math.cos(rad(lon));
  const py = Math.cos(rad(lat)) * Math.sin(rad(lon));
  return mix([
    [r * (px - py) * Math.SQRT1_2, SIDE],
    [r * (px + py) * Math.SQRT1_2, NEAR],
    [r * Math.sin(rad(lat)), AXIS],
  ]);
};

/** Points along a curve given as a function of 0..1. */
const sample = (curve: (t: number) => V, steps: number): V[] => Array.from({ length: steps + 1 }, (_, i) => curve(i / steps));

/** The great-circle arc between two places on the globe. */
const arc = (a: [number, number], b: [number, number], steps = 24): V[] => {
  const p = geo(a[0], a[1], 1);
  const q = geo(b[0], b[1], 1);
  const angle = Math.acos(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]);
  return sample(
    (t) =>
      mix([
        [(R * Math.sin((1 - t) * angle)) / Math.sin(angle), p],
        [(R * Math.sin(t * angle)) / Math.sin(angle), q],
      ]),
    steps,
  );
};

/** How far a point sits toward the viewer: above zero is the half of the globe you can see. */
const depth = (v: V) => v[0] + v[1] + v[2];

/** Keeps the stretches of a curve on the near half of the globe, cut cleanly at the edge, as screen polylines. */
const seen = (curve: V[]): P[][] => {
  const runs: P[][] = [];
  let run: P[] = [];
  curve.forEach((v, i) => {
    const prev = i > 0 ? curve[i - 1] : null;
    if (prev && depth(prev) > 0 !== depth(v) > 0) {
      // Where the curve crosses the edge of the globe.
      const k = depth(prev) / (depth(prev) - depth(v));
      run.push(at(add(prev, add(v, prev, -1), k)));
    }
    if (depth(v) > 0) run.push(at(v));
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  });
  if (run.length) runs.push(run);
  return runs.filter((r) => r.length > 1);
};

/* The grid: three parallels and four great circles through the poles. */
const PARALLELS = [-40, 0, 40].map((lat) => ({ lat, runs: seen(sample((t) => geo(lat, t * 360), 90)) }));
const MERIDIANS = [0, 45, 90, 135].map((lon) => ({
  lon,
  runs: seen(
    sample(
      (t) =>
        mix([
          [Math.cos(t * 2 * Math.PI), geo(0, lon)],
          [R * Math.sin(t * 2 * Math.PI), AXIS],
        ]),
      90,
    ),
  ),
}));

/* The two routes between the same two places: straight across, and the long way round by three stops. */
const A: [number, number] = [34, 68];
const B: [number, number] = [35, -8];
const STOPS: [number, number][] = [
  [0, 73],
  [-22, 36],
  [-6, -4],
];
const SHORT = seen(arc(A, B));
/** The long way as one line, leg by leg, so its dashes run unbroken through the stops. */
const LEGS = [A, ...STOPS, B];
const LONG = seen(LEGS.slice(1).flatMap((to, i) => arc(LEGS[i], to).slice(i ? 1 : 0)));
const START = at(geo(...A));
const END = at(geo(...B));
/** Where the parcel waits before it sets out, measured from where it rests. */
const GLIDE: P = [Math.round((START[0] - END[0]) * 10) / 10, Math.round((START[1] - END[1]) * 10) / 10];

/* The bracket: half a ring from pole to pole, round the side the axis leans to. */
const ring = (from: number, to: number) => sample((t) => mix([[RING * Math.cos(rad(from + t * (to - from))), ACROSS], [RING * Math.sin(rad(from + t * (to - from))), UP]]), 48).map(at);
const POLE = 90 + (TILT * 180) / Math.PI;
/** The lower half passes behind the globe and is drawn before it; the upper half is drawn after. */
const BRACKET_LOW = ring(175, POLE + 180);
const BRACKET_HIGH = ring(POLE, 180);
/** The pin at the top of the bracket, and the pole of the globe it holds. */
const PIN = at(mix([[RING, AXIS]]));
const TIP = at(mix([[R, AXIS]]));

/** A band with a steel edge on each side: the bracket's flat strip. */
function Band({ points }: { points: P[] }) {
  return (
    <g fill="none" strokeLinejoin="round">
      <polyline points={pts(...points)} stroke={STEEL} strokeWidth="5" />
      <polyline points={pts(...points)} stroke={FACE.left} strokeWidth="2.5" />
    </g>
  );
}

export default function PurchasingTurnaround() {
  const [cx, cy] = at([0, 0, 0]);
  const low = iso(C[0], C[1], FOOT.z0);
  const high = iso(C[0], C[1], FOOT.z1);
  const rx = FOOT.r * PX;
  const foot = at([0, 0, -RING]);
  return (
    <g transform={`translate(${SHIFT[0]} ${SHIFT[1]})`}>
      {/* The foot: a short round base, with a collar where the stem stands. */}
      <Disc x={C[0]} y={C[1]} z={FOOT.z0} r={FOOT.r} fill={FACE.left} />
      <rect x={low[0] - rx} y={high[1]} width={rx * 2} height={low[1] - high[1]} fill={FACE.left} />
      <line x1={low[0] - rx} y1={high[1]} x2={low[0] - rx} y2={low[1]} stroke={STEEL} strokeWidth="1.25" />
      <line x1={low[0] + rx} y1={high[1]} x2={low[0] + rx} y2={low[1]} stroke={STEEL} strokeWidth="1.25" />
      <Disc x={C[0]} y={C[1]} z={FOOT.z1} r={FOOT.r} fill={FACE.top} />
      <Disc x={C[0]} y={C[1]} z={FOOT.z1} r={0.34} fill={FACE.left} width={1} />

      {/* The stem, from the collar up to the foot of the bracket behind the globe. */}
      <polygon points={pts([foot[0] - 2.5, foot[1]], [foot[0] + 2.5, foot[1]], [high[0] + 2.5, high[1]], [high[0] - 2.5, high[1]])} fill={FACE.left} stroke={STEEL} strokeWidth="1" strokeLinejoin="round" />

      {/* The lower half of the bracket. The globe then hides where it passes behind. */}
      <Band points={BRACKET_LOW} />

      {/* The globe. */}
      <circle cx={cx} cy={cy} r={R * PX} fill={FACE.top} stroke={STEEL} strokeWidth="1.25" />

      {/* The grid on the near half: parallels, with the equator a shade stronger, and meridians. */}
      <g fill="none" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
        {MERIDIANS.map((m) => m.runs.map((run, i) => <polyline key={`m-${m.lon}-${i}`} points={pts(...run)} stroke={FAINT} />))}
        {PARALLELS.map((p) => p.runs.map((run, i) => <polyline key={`p-${p.lat}-${i}`} points={pts(...run)} stroke={p.lat === 0 ? STEEL : FAINT} />))}
      </g>

      {/* The upper half of the bracket, with the pin that holds the globe by its pole. */}
      <Band points={BRACKET_HIGH} />
      <line x1={PIN[0]} y1={PIN[1]} x2={TIP[0]} y2={TIP[1]} stroke={STEEL} strokeWidth="1.25" strokeLinecap="round" />
      <circle cx={PIN[0]} cy={PIN[1]} r="3.5" fill={FACE.left} stroke={STEEL} strokeWidth="1.25" />

      {/* The long way round: dashed, with a dot at each of its three stops. */}
      {LONG.map((run, i) => (
        <polyline key={`long-${i}`} points={pts(...run)} fill="none" stroke={LIGHT} strokeWidth="1.25" strokeDasharray="2 4" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {STOPS.map((s) => {
        const [x, y] = at(geo(...s));
        return <circle key={s.join()} cx={x} cy={y} r="2.5" fill={LIGHT} />;
      })}

      {/* The short direct route, in white, from its starting dot. */}
      {SHORT.map((run, i) => (
        <polyline key={`short-${i}`} points={pts(...run)} fill="none" stroke={WHITE} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <circle cx={START[0]} cy={START[1]} r="3" fill={WHITE} />

      {/* The parcel: it sets out from the start, runs the short route, and rests delivered. */}
      <Move x={GLIDE[0]} y={GLIDE[1]} o={1}>
        <circle cx={END[0]} cy={END[1]} r="4" fill={AMBER} />
      </Move>
    </g>
  );
}
