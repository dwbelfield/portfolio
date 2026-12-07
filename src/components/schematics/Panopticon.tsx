import { AMBER, FACE, FAINT, LIGHT, Pulse, STEEL, WHITE, draw } from "./kit";

export const label = "A schematic of Bentham’s Panopticon: a ring of cells round a central tower, with sight lines running from the tower’s lit lantern out to every cell.";
export const openLabel = "The same ring of cells and tower, but the tower is drawn as glass with the guard visible inside, and the sight lines run from every cell in to the tower.";

/* Bentham's Panopticon: a ring of cells, a well, and one tower in the middle. Drawn twice. Closed, the tower is the
   one white part and its lantern the one amber mark, and the sight lines draw themselves out from it to every cell.
   Open, the tower is glass, the guard inside is the amber mark, the people in the cells are the white part, and the
   sight lines draw themselves in from the cells to the guard. */

/** The centre of the building's floor on screen. Circles lying flat draw as ellipses 0.577 as tall as wide. */
const C = { x: 200, y: 186 };
const FLAT = 0.5774;
/** Radii on the floor: the outer wall, the inner edge of the cells, and the tower. */
const R = { wall: 150, well: 104, tower: 20 };
/** Heights in screen units: the cell block, and the tower up to its lantern and roof. */
const H = { block: 34, lantern: 96, band: 14, roof: 22 };
const CELLS = 16;

const r1 = (n: number) => Math.round(n * 10) / 10;
/** A point on a flat circle of radius r, `deg` degrees round from the right, lifted by `up`. */
const at = (r: number, deg: number, up = 0): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [r1(C.x + r * Math.cos(a)), r1(C.y + r * FLAT * Math.sin(a) - up)];
};
const oval = (r: number, up: number) => ({ cx: C.x, cy: r1(C.y - up), rx: r, ry: r1(r * FLAT) });
/** The near half of a flat circle, left to right. */
const near = (r: number, up: number) => `M${C.x - r},${r1(C.y - up)} A${r},${r1(r * FLAT)} 0 0 0 ${C.x + r},${r1(C.y - up)}`;

/** The angles the sight lines run at: every cell but the ones straight behind and straight in front of the tower. */
const SIGHT = Array.from({ length: CELLS }, (_, i) => (i + 0.5) * (360 / CELLS)).filter((d) => Math.abs(d - 90) > 20 && Math.abs(d - 270) > 20);

function Drawing({ open }: { open: boolean }) {
  /** The middle of the lantern's slit, on the near face of the tower. */
  const eye: [number, number] = [C.x, r1(C.y - H.lantern - H.band / 2 + R.tower * FLAT)];
  return (
    <>
      {/* The cell block: its outer wall, its roof, the walls between cells, and the well in the middle. */}
      <path d={`${near(R.wall, 0)} L${C.x + R.wall},${C.y - H.block} A${R.wall},${r1(R.wall * FLAT)} 0 0 1 ${C.x - R.wall},${C.y - H.block} Z`} fill={FACE.left} stroke={STEEL} strokeWidth="1.25" strokeLinejoin="round" />
      <ellipse {...oval(R.wall, H.block)} fill={FACE.top} stroke={STEEL} strokeWidth="1.25" />
      <ellipse {...oval(R.well, H.block)} fill={FACE.right} stroke={STEEL} strokeWidth="1.25" />
      {Array.from({ length: CELLS }, (_, i) => i * (360 / CELLS)).map((d) => {
        const [x1, y1] = at(R.well, d, H.block);
        const [x2, y2] = at(R.wall, d, H.block);
        return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke={FAINT} strokeWidth="1" />;
      })}
      {/* Where the far wall of the well meets its floor: the part of that edge the near cells do not hide. */}
      <path d={`M${at(R.well, 196.5).join(",")} A${R.well},${r1(R.well * FLAT)} 0 0 1 ${at(R.well, 343.5).join(",")}`} stroke={FAINT} strokeWidth="1" />

      {/* Someone in every cell. */}
      {Array.from({ length: CELLS }, (_, i) => (i + 0.5) * (360 / CELLS)).map((d) => {
        const [x, y] = at((R.wall + R.well) / 2, d, H.block);
        return <circle key={d} cx={x} cy={y} r={open ? 3 : 2.5} fill={open ? WHITE : LIGHT} />;
      })}

      {/* The tower, standing in the well: solid and white when closed, glass when open. */}
      <g stroke={open ? STEEL : WHITE} strokeWidth={open ? 1.25 : 1.5} strokeLinejoin="round" strokeDasharray={open ? "3 4" : undefined}>
        <path d={`${near(R.tower, 0)} L${C.x + R.tower},${C.y - H.lantern - H.band} L${C.x - R.tower},${C.y - H.lantern - H.band} Z`} fill={open ? "none" : FACE.left} />
        <path d={near(R.tower, H.lantern)} fill="none" strokeWidth="1" />
        <ellipse {...oval(R.tower, H.lantern + H.band)} fill={open ? "none" : FACE.top} />
        <path d={`M${C.x - R.tower},${C.y - H.lantern - H.band} L${C.x},${C.y - H.lantern - H.band - H.roof} L${C.x + R.tower},${C.y - H.lantern - H.band}`} fill={open ? "none" : FACE.top} />
      </g>

      {/* The sight lines, from the lantern out to the cells. */}
      {SIGHT.map((d, i) => {
        const [x, y] = at((R.wall + R.well) / 2, d, H.block);
        const [from, to] = open ? [[x, y], eye] : [eye, [x, y]];
        return <line key={d} className={draw} pathLength={1} style={{ "--n": i * 0.6 } as React.CSSProperties} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={open ? LIGHT : STEEL} strokeWidth="1" />;
      })}

      {/* The one amber mark: the lantern the guard looks out of, or, through glass, the guard. */}
      <Pulse t={5} o={0.5}>
        {open ? <circle cx={eye[0]} cy={eye[1]} r="5.5" fill={AMBER} /> : <rect x={C.x - 9} y={r1(eye[1] - 2.5)} width="18" height="5" rx="2.5" fill={AMBER} />}
      </Pulse>
    </>
  );
}

export default function Panopticon() {
  return <Drawing open={false} />;
}

/** The same building with the glass made two-way. */
export function PanopticonOpen() {
  return <Drawing open />;
}
