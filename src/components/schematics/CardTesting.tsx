import { AMBER, Box, FACE, FAINT, Flat, Seg, STEEL, Travel, WHITE, iso } from "./kit";

export const label =
  "A schematic of a scanner arch over a conveyor belt of payment cards: cards queue up before the arch, and beyond it a few carry on, two wait on a side tray, and the rest slide down a chute into a bin.";

/* The gate: every card on the belt goes under one arch, and the belt splits three ways behind it. */

type V = [number, number, number];

const CARD = { w: 0.85, d: 0.5 };
/** The height a card lies at: just clear of the belt and tray tops. */
const LIE = 0.19;
/**
 * Travel starts each card 0.7 seconds after the one before it, in a 5 second
 * loop. A card that goes this much further than the gap to the next card
 * fades out exactly where that card fades in, so the flow has no seam.
 */
const REACH = 1 / (1 - 0.7 / 5);
/** A screen distance, to a tenth of a unit. */
const px = (v: number) => Math.round(v * 10) / 10;
/** One slot along the belt in world units, and how far a card on it travels on screen. */
const PITCH = 1.1;
const STEP = { x: px(PITCH * REACH * 22.5), y: px(PITCH * REACH * 13) };

/** Cards on the belt, far end first. The faint ones are the attack attempts; fewer cards come out than go in. */
const BELT = [
  { x: -3, stroke: FAINT },
  { x: -1.9, stroke: FAINT },
  { x: -0.8, stroke: STEEL },
  { x: 0.3, stroke: FAINT },
  { x: 3.2, stroke: STEEL },
  { x: 4.8, stroke: STEEL },
];

/** The reject chute: it leaves the near edge of the belt and falls to the rim of the bin. */
const CHUTE = { x: 3, w: 1.1, y0: 1.6, y1: 3.1, z0: 0.18, z1: -0.8 };
const FALL = (CHUTE.z0 - CHUTE.z1) / (CHUTE.y1 - CHUTE.y0);
/** Where the two rejected cards rest on the slope (their upper edges), and how far each slides on screen: about half the chute. */
const REJECTS = [1.75, 2.45];
const DROP = (REJECTS[1] - REJECTS[0]) * REACH;
const SLIDE = { x: px(-DROP * 22.5), y: px(DROP * (13 + FALL * 26)) };

/** A payment card lying flat with its stripe. `fall` tips it down the chute. */
function Card({ x, y, z = LIE, fall = 0, stroke }: { x: number; y: number; z?: number; fall?: number; stroke: string }) {
  const at = (dx: number, dy: number): V => [x + dx, y + dy, z - dy * fall];
  return (
    <>
      <Flat points={[at(0, 0), at(CARD.w, 0), at(CARD.w, CARD.d), at(0, CARD.d)]} stroke={stroke} fill={FACE.top} width={1.25} />
      <Seg a={at(0.12, 0.18)} b={at(0.73, 0.18)} stroke={stroke} />
    </>
  );
}

export default function CardTesting() {
  const beamA = iso(2.1, 0.68, LIE);
  const beamB = iso(2.1, 1.52, LIE);
  return (
    <g transform="translate(5 -14)">
      {/* The review tray on the far side, with two cards held on it for a person to look at. They never move. */}
      <Box x={3} y={-0.9} z={0} w={1.1} d={1.5} h={0.18} />
      <Card x={3.125} y={-0.72} stroke={STEEL} />
      <Card x={3.125} y={-0.05} stroke={STEEL} />

      {/* The far post of the arch, behind the belt. */}
      <Box x={1.9} y={0.25} z={0} w={0.4} d={0.25} h={1.6} stroke={WHITE} width={1.5} />

      {/* The belt: one long slab. */}
      <Box x={-3.3} y={0.6} z={0} w={10.3} d={1} h={0.18} />

      {/* The cards on the belt. Each moves on to the next slot, so the line reads as a steady flow. */}
      {BELT.map((c, n) => (
        <Travel key={c.x} n={n} x={STEP.x} y={STEP.y} t={5}>
          <Card x={c.x} y={0.85} stroke={c.stroke} />
        </Travel>
      ))}

      {/* The scan beam across the belt under the arch: the one amber mark. It lies over a card as the card passes. */}
      <line x1={beamA[0]} y1={beamA[1]} x2={beamB[0]} y2={beamB[1]} stroke={AMBER} strokeWidth="3" strokeLinecap="round" />

      {/* The near post and the lintel, in front of the belt: with the far post, the one white part. */}
      <Box x={1.9} y={1.7} z={0} w={0.4} d={0.25} h={1.6} stroke={WHITE} width={1.5} />
      <Box x={1.9} y={0.25} z={1.6} w={0.4} d={1.7} h={0.25} stroke={WHITE} width={1.5} />

      {/* The reject chute on the near side, and the two rejected cards sliding down it. */}
      <Flat
        points={[
          [CHUTE.x, CHUTE.y0, CHUTE.z0],
          [CHUTE.x + CHUTE.w, CHUTE.y0, CHUTE.z0],
          [CHUTE.x + CHUTE.w, CHUTE.y1, CHUTE.z1],
          [CHUTE.x, CHUTE.y1, CHUTE.z1],
        ]}
        fill={FACE.left}
        width={1.25}
      />
      {REJECTS.map((y, n) => (
        <Travel key={y} n={BELT.length + n} x={SLIDE.x} y={SLIDE.y} t={5}>
          <Card x={CHUTE.x + 0.125} y={y} z={CHUTE.z0 + 0.01 - (y - CHUTE.y0) * FALL} fall={FALL} stroke={FAINT} />
        </Travel>
      ))}

      {/* The catch bin under the end of the chute, open at the top. A card that slides off the chute goes out of sight inside it. */}
      <Box x={2.9} y={CHUTE.y1} z={-1.35} w={1.3} d={0.9} h={0.55} stroke={FAINT} />
      <Flat
        points={[
          [3.08, CHUTE.y1 + 0.18, CHUTE.z1],
          [4.02, CHUTE.y1 + 0.18, CHUTE.z1],
          [4.02, CHUTE.y1 + 0.72, CHUTE.z1],
          [3.08, CHUTE.y1 + 0.72, CHUTE.z1],
        ]}
        stroke={FAINT}
        fill={FACE.right}
      />
      {/* The lip of the chute again, so the bin's rim does not dim it. */}
      <Seg a={[CHUTE.x, CHUTE.y1, CHUTE.z1]} b={[CHUTE.x + CHUTE.w, CHUTE.y1, CHUTE.z1]} stroke={STEEL} width={1.25} />
    </g>
  );
}
