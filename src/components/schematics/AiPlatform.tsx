import { AMBER, FACE, FAINT, Flat, LIGHT, STEEL, Seg, WHITE, draw, iso, pts } from "./kit";

export const label = "A schematic of a sheet of paper with a two-storey frame rising off it line by line, and a plumb line hanging from its top corner.";

/* The specification as a sheet of paper, and the platform as a bare frame built up from it. A plumb line checks that it stands true. */

type V3 = [number, number, number];
type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
/** One frame member: it draws itself from `a` to `b`, and `n` is its turn. */
type Member = { a: V3; b: V3; stroke: string; n: number };

/** The frame's footprint on the sheet, and the heights of its two storeys. */
const F = { x0: 1.4, x1: 5, y0: 0.7, y1: 3.3, mid: 1.4, top: 2.8 };
/** How far out along x the plumb line hangs, and the height its bob hangs from. */
const PLUMB = { x: 5.7, z: 0.5 };
/** Shift that centres the whole drawing in the frame. */
const SHIFT = "translate(10 -8)";

/** The written lines down the sheet's margin, in two paragraphs: [y, where the line ends along x]. */
const WRITTEN: [number, number][] = [
  [0.9, 1.05],
  [1.3, 0.85],
  [1.7, 1.05],
  [2.5, 1.05],
  [2.9, 0.8],
  [3.3, 0.95],
];

const post = (x: number, y: number, stroke: string, n: number): Member => ({ a: [x, y, 0], b: [x, y, F.top], stroke, n });
/** A ring of beams at height z comes in halves: the two that leave the far corner, and the two that meet at the near one. */
const far = (z: number, stroke: string, n: number): Member[] => [
  { a: [F.x0, F.y0, z], b: [F.x1, F.y0, z], stroke, n },
  { a: [F.x0, F.y0, z], b: [F.x0, F.y1, z], stroke, n: n + 1 },
];
const near = (z: number, stroke: string, n: number): Member[] => [
  { a: [F.x0, F.y1, z], b: [F.x1, F.y1, z], stroke, n },
  { a: [F.x1, F.y0, z], b: [F.x1, F.y1, z], stroke, n: n + 1 },
];

/* Far members first. The turns run posts, lower ring, braces, top ring, so the frame builds upward from the paper. */
const members: Member[] = [
  post(F.x0, F.y0, STEEL, 0),
  ...far(F.mid, STEEL, 3),
  // The braces: one leans across the lower storey, one across the upper.
  { a: [F.x1, F.y1, 0], b: [F.x0, F.y1, F.mid], stroke: STEEL, n: 6 },
  { a: [F.x1, F.y1, F.mid], b: [F.x1, F.y0, F.top], stroke: STEEL, n: 7 },
  post(F.x0, F.y1, LIGHT, 1),
  post(F.x1, F.y0, LIGHT, 2),
  ...near(F.mid, LIGHT, 5),
  post(F.x1, F.y1, LIGHT, 3),
  ...far(F.top, LIGHT, 8),
  ...near(F.top, LIGHT, 10),
];

export default function AiPlatform() {
  const bob = iso(PLUMB.x, F.y1, PLUMB.z);
  return (
    <g transform={SHIFT}>
      {/* The sheet: paper with no thickness, its far right corner folded over. */}
      <Flat
        points={[
          [-0.3, -0.3, 0],
          [5.4, -0.3, 0],
          [6.3, 0.6, 0],
          [6.3, 4.3, 0],
          [-0.3, 4.3, 0],
        ]}
        stroke={WHITE}
        fill={FACE.top}
        width={1.5}
      />
      <Flat
        points={[
          [5.4, -0.3, 0],
          [6.3, 0.6, 0],
          [5.4, 0.6, 0],
        ]}
        stroke={WHITE}
        fill={FACE.left}
        width={1.25}
      />

      {/* What is written on it, and the plan of the frame. */}
      {WRITTEN.map(([y, end]) => (
        <Seg key={y} a={[0.4, y, 0]} b={[end, y, 0]} />
      ))}
      <Flat
        points={[
          [F.x0, F.y0, 0],
          [F.x1, F.y0, 0],
          [F.x1, F.y1, 0],
          [F.x0, F.y1, 0],
        ]}
        stroke={FAINT}
        dash="2 3"
      />

      {/* The frame, lines only. Square line ends, so a member that has not been drawn yet leaves no dot. */}
      {members.map(({ a, b, stroke, n }, i) => {
        const p = iso(...a);
        const q = iso(...b);
        return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={stroke} strokeWidth="1.25" pathLength={1} className={draw} style={{ "--n": n } as Vars} />;
      })}

      {/* The plumb line: an arm out from the top near corner, the string, and the bob just clear of the paper. */}
      <Seg a={[F.x1, F.y1, F.top]} b={[PLUMB.x, F.y1, F.top]} stroke={LIGHT} width={1.25} />
      <Seg a={[PLUMB.x, F.y1, F.top]} b={[PLUMB.x, F.y1, PLUMB.z]} stroke={LIGHT} />
      <polygon points={pts(bob, [bob[0] + 4, bob[1] + 4], [bob[0], bob[1] + 11], [bob[0] - 4, bob[1] + 4])} fill={AMBER} />
    </g>
  );
}
