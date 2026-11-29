import { Disc, Drop, Flat, Seg, AMBER, FACE, FAINT, LIGHT, STEEL, WHITE, iso, pts } from "./kit";

export const label = "A schematic of a desk spike: a deep, untidy pile of paper slips on a needle, with the top three slips settling onto the pile one by one.";

/* The spike: a weighted round base, a needle, and ten finished tickets pushed onto it. The top three hang on the needle, then settle. */

/** The needle's axis on the floor, and the height of its tip. */
const AX = 3.2;
const AY = 2.2;
const TIP = 6;
/** The base: its radius, its thickness, and how far its left and right extremes sit from the axis along x and y. */
const BASE = { r: 2.2, h: 0.55 };
const EDGE = BASE.r / Math.SQRT2;
/** Half the length and half the width of a slip. */
const A = 2.6;
const B = 1.35;
/** How far each slip is turned about the needle, in degrees, from the bottom of the pile up. */
const TURNS = [-14, 9, -4, 17, -10, 5, -18, 12, -6, 3];
/** How many slips stay put; the rest fall. */
const STILL = 7;

const slips = TURNS.map((deg, k) => {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  const z = 0.12 + 0.23 * k;
  /** A point on the slip, given along its length (u) and across its width (v). */
  const at = (u: number, v: number) => iso(AX + u * c - v * s, AY + u * s + v * c, z);
  return {
    k,
    z,
    outline: pts(at(-A, -B), at(A, -B), at(A, B), at(-A, B)),
    // The tear line across the near end.
    tear: [at(A - 0.75, -B), at(A - 0.75, B)],
    // How much needle the far half of the slip covers on screen, as a height.
    cover: Math.min(A / Math.abs(c + s), B / Math.abs(c - s)),
  };
});

export default function SupportAtScale() {
  const bead = iso(AX, AY, TIP);
  return (
    <g transform="translate(0 16)">
      {/* The weighted base: underside, wall, then the top face. */}
      <Disc x={AX} y={AY} z={-BASE.h} r={BASE.r} fill={FACE.left} />
      <Flat
        points={[
          [AX - EDGE, AY + EDGE, 0],
          [AX + EDGE, AY - EDGE, 0],
          [AX + EDGE, AY - EDGE, -BASE.h],
          [AX - EDGE, AY + EDGE, -BASE.h],
        ]}
        stroke="none"
        fill={FACE.left}
      />
      <Seg a={[AX - EDGE, AY + EDGE, 0]} b={[AX - EDGE, AY + EDGE, -BASE.h]} stroke={STEEL} width={1.25} />
      <Seg a={[AX + EDGE, AY - EDGE, 0]} b={[AX + EDGE, AY - EDGE, -BASE.h]} stroke={STEEL} width={1.25} />
      <Disc x={AX} y={AY} z={0} r={BASE.r} fill={FACE.top} />

      {/* The settled pile, bottom to top. Every other slip is drawn quieter so the edges do not crowd. */}
      {slips.slice(0, STILL).map((s) => (
        <polygon key={`slip-${s.k}`} points={s.outline} fill={FACE.top} stroke={s.k % 2 === 1 ? FAINT : STEEL} strokeWidth="1.25" strokeLinejoin="round" />
      ))}

      {/* The needle, from the top of the settled pile to its tip. */}
      <Seg a={[AX, AY, slips[STILL - 1].z]} b={[AX, AY, TIP]} stroke={LIGHT} width={1.5} />

      {/* The three falling slips. Each hides the needle below its hole, then a stub puts back the part its far half covered. */}
      {slips.slice(STILL).map((s, i) => {
        const top = s.k === slips.length - 1;
        return (
          <Drop key={`slip-${s.k}`} n={i * 4} h={24 + i * 10}>
            <polygon points={s.outline} fill={FACE.top} stroke={top ? WHITE : STEEL} strokeWidth={top ? 1.5 : 1.25} strokeLinejoin="round" />
            {top && <line x1={s.tear[0][0]} y1={s.tear[0][1]} x2={s.tear[1][0]} y2={s.tear[1][1]} stroke={WHITE} strokeWidth="1" strokeDasharray="4 3" />}
            <Seg a={[AX, AY, s.z]} b={[AX, AY, s.z + s.cover + 0.08]} stroke={LIGHT} width={1.5} />
          </Drop>
        );
      })}

      {/* The bead on the needle's tip: the one amber mark. */}
      <circle cx={bead[0]} cy={bead[1]} r="3.5" fill={AMBER} />
    </g>
  );
}
