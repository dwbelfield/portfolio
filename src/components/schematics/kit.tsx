/**
 * The drawing kit every schematic is made from: one isometric projection, a
 * small palette, a few solids and lines, and wrappers for the motion classes
 * (styled under "Schematics" in globals.css). A drawing is one file in this
 * folder that uses only this kit, so all of them share a hand.
 *
 * The drawing space is 400 by 320. World units: x runs down to the right,
 * y down to the left, z straight up. A floor of about 6 by 4 units sits in
 * the middle of the frame; keep everything within x -0.5..6.5, y -0.5..4.5,
 * z -1.6..3 and it stays in view.
 *
 * Colour: steel lines on dark faces, ONE part picked out in white, and ONE
 * small amber mark. Motion: slow, looping, and the resting drawing (no
 * animation) must already be the finished picture.
 */

export const W = 400;
export const H = 320;
/** Lines, from quietest to loudest. */
export const FAINT = "#3A444D";
export const STEEL = "#5B6772";
export const LIGHT = "#8E9AA4";
export const WHITE = "#F5F6F7";
/** The one accent. Use it once per drawing, small. */
export const AMBER = "var(--accent)";
/** Fills for the three faces you can see of a solid, so nearer solids hide farther ones. */
export const FACE = { top: "#1B2126", left: "#161B20", right: "#12161A" };

export type P = [number, number];
type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/** Isometric projection of a world point to the 400 by 320 frame. */
export const iso = (x: number, y: number, z: number): P => [177.5 + (x - y) * 22.5, 122 + (x + y) * 13 - z * 26];
/** Screen points as an SVG points string. */
export const pts = (...p: P[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/**
 * A box by its near-origin corner (x, y, z) and size (w along x, d along y,
 * h up): the three faces you can see. Draw far boxes before near ones (sort
 * by x + y, then z) so the fills overlap correctly.
 */
export function Box({ x, y, z, w, d, h, stroke = STEEL, width = 1.25 }: { x: number; y: number; z: number; w: number; d: number; h: number; stroke?: string; width?: number }) {
  const t = z + h;
  const top = pts(iso(x, y, t), iso(x + w, y, t), iso(x + w, y + d, t), iso(x, y + d, t));
  const left = pts(iso(x, y + d, t), iso(x + w, y + d, t), iso(x + w, y + d, z), iso(x, y + d, z));
  const right = pts(iso(x + w, y, t), iso(x + w, y + d, t), iso(x + w, y + d, z), iso(x + w, y, z));
  return (
    <g stroke={stroke} strokeWidth={width} strokeLinejoin="round">
      <polygon points={left} fill={FACE.left} />
      <polygon points={right} fill={FACE.right} />
      <polygon points={top} fill={FACE.top} />
    </g>
  );
}

/** The floor plate most drawings stand on. */
export const Base = ({ stroke = STEEL }: { stroke?: string }) => <Box x={-0.3} y={-0.3} z={-0.3} w={6.6} d={4.6} h={0.3} stroke={stroke} />;

/** A straight line between two world points. `dash` makes it dotted, for guides and ties. */
export function Seg({ a, b, stroke = FAINT, width = 1, dash, className }: { a: [number, number, number]; b: [number, number, number]; stroke?: string; width?: number; dash?: string; className?: string }) {
  const p = iso(...a);
  const q = iso(...b);
  return <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={stroke} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" className={className} />;
}

/** A flat outline through world points, closed: a marking on the floor, a sheet, a screen. */
export function Flat({ points, stroke = STEEL, fill = "none", width = 1, dash }: { points: [number, number, number][]; stroke?: string; fill?: string; width?: number; dash?: string }) {
  return <polygon points={pts(...points.map((p) => iso(...p)))} stroke={stroke} fill={fill} strokeWidth={width} strokeDasharray={dash} strokeLinejoin="round" />;
}

/** A circle lying flat at height z, radius r in world units: it draws as an ellipse. */
export function Disc({ x, y, z, r, stroke = STEEL, fill = "none", width = 1.25, dash }: { x: number; y: number; z: number; r: number; stroke?: string; fill?: string; width?: number; dash?: string }) {
  const [cx, cy] = iso(x, y, z);
  return <ellipse cx={cx} cy={cy} rx={r * 31.82} ry={r * 18.38} stroke={stroke} fill={fill} strokeWidth={width} strokeDasharray={dash} />;
}

/** A short amber mark along the near-left face of a box at height z: the one accent in a drawing. */
export function Tag({ x, y, z, w }: { x: number; y: number; z: number; w: number }) {
  const a = iso(x, y, z);
  const b = iso(x + w, y, z);
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={AMBER} strokeWidth="3" strokeLinecap="round" />;
}

/* ---- Motion. Each wraps its children in a group; `n` staggers the start. ---- */

/** Hangs `h` units above its place, then settles, holds, and lifts again (a 10 second loop). */
export function Drop({ n = 0, h, children }: { n?: number; h: number; children: React.ReactNode }) {
  return (
    <g className="schem-drop" style={{ "--n": n, "--h": h } as Vars}>
      {children}
    </g>
  );
}

/** Starts offset by (x, y) screen units, slides into place, holds, and returns (the same 10 second loop). `o` is how faint it is while away. */
export function Move({ n = 0, x = 0, y = 0, o = 0.38, children }: { n?: number; x?: number; y?: number; o?: number; children: React.ReactNode }) {
  return (
    <g className="schem-move" style={{ "--n": n, "--x": x, "--y": y, "--o": o } as Vars}>
      {children}
    </g>
  );
}

/** Dims to `o` and brightens, every `t` seconds. */
export function Pulse({ n = 0, t = 4, o = 0.3, children }: { n?: number; t?: number; o?: number; children: React.ReactNode }) {
  return (
    <g className="schem-pulse" style={{ "--n": n, "--t": t, "--o": o } as Vars}>
      {children}
    </g>
  );
}

/** Travels from its place to (x, y) screen units away in `t` seconds, fading in and out, again and again: for things in flow. */
export function Travel({ n = 0, x = 0, y = 0, t = 6, children }: { n?: number; x?: number; y?: number; t?: number; children: React.ReactNode }) {
  return (
    <g className="schem-travel" style={{ "--n": n, "--x": x, "--y": y, "--t": t } as Vars}>
      {children}
    </g>
  );
}

/**
 * For a line that draws itself, holds, and clears: put className={draw} and
 * pathLength={1} on a <path>, <line> or <polyline>, and style={{ "--n": 2 }}
 * to stagger it.
 */
export const draw = "schem-draw";
