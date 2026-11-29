import { Box, Drop, FAINT, STEEL, WHITE, AMBER, iso, pts, type P } from "./kit";

export const label = "A schematic of a parts shelf: twelve bins settle into their places one by one.";

/* The shelf: a rack of twelve parts bins. They hang above their places, then settle in one by one. */

const COLS = 4;
const ROWS = 3;
const SLOT = { w: 1.1, d: 0.95 };
const slots = Array.from({ length: COLS * ROWS }, (_, n) => {
  const i = n % COLS;
  const j = Math.floor(n / COLS);
  return { i, j, x: 0.2 + i * 1.5, y: 0.19 + j * 1.333 };
})
  // Far bins first, so the near ones are drawn over them.
  .sort((a, b) => a.x + a.y - (b.x + b.y));
/** The bin picked out in white, carrying the amber tag. */
const KEY = { i: 2, j: 2 };

export default function PartsBacklog() {
  return (
    <>
      {/* The pallet under the shelf, held apart from it, and the lines that tie the two together. */}
      {[-0.3, 1.75, 3.8].map((y) => (
        <Box key={y} x={-0.3} y={y} z={-1.55} w={6.6} d={0.5} h={0.3} stroke={FAINT} />
      ))}
      {(
        [
          [-0.3, 4.3],
          [6.3, 4.3],
          [6.3, -0.3],
        ] as P[]
      ).map(([x, y]) => {
        const a = iso(x, y, -0.3);
        const b = iso(x, y, -1.25);
        return <line key={`${x}-${y}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={FAINT} strokeWidth="1" strokeDasharray="2 4" strokeLinecap="round" />;
      })}

      {/* The shelf itself, with a place marked for every bin. */}
      <Box x={-0.3} y={-0.3} z={-0.3} w={6.6} d={4.6} h={0.3} />
      {slots.map((s) => (
        <polygon
          key={`slot-${s.i}-${s.j}`}
          points={pts(iso(s.x, s.y, 0), iso(s.x + SLOT.w, s.y, 0), iso(s.x + SLOT.w, s.y + SLOT.d, 0), iso(s.x, s.y + SLOT.d, 0))}
          fill="none"
          stroke={FAINT}
          strokeWidth="1"
          strokeDasharray="2 3"
        />
      ))}

      {/* The bins. Each has a line showing where it comes down. */}
      {slots.map((s, n) => {
        const key = s.i === KEY.i && s.j === KEY.j;
        const c = iso(s.x + SLOT.w / 2, s.y + SLOT.d / 2, 0.7);
        const tagA = iso(s.x + 0.28, s.y + SLOT.d, 0.48);
        const tagB = iso(s.x + 0.82, s.y + SLOT.d, 0.48);
        return (
          <g key={`bin-${s.i}-${s.j}`}>
            <line x1={c[0]} y1={c[1] - 44} x2={c[0]} y2={c[1]} stroke={FAINT} strokeWidth="1" strokeDasharray="1 4" strokeLinecap="round" />
            <Drop n={n} h={26 + ((n * 7) % 5) * 5}>
              <Box x={s.x} y={s.y} z={0} w={SLOT.w} d={SLOT.d} h={0.7} stroke={key ? WHITE : STEEL} width={key ? 1.5 : 1.25} />
              {key && <line x1={tagA[0]} y1={tagA[1]} x2={tagB[0]} y2={tagB[1]} stroke={AMBER} strokeWidth="3" strokeLinecap="round" />}
            </Drop>
          </g>
        );
      })}
    </>
  );
}
