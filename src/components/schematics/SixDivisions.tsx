import { Box, Flat, Pulse, Seg, Tag, FACE, FAINT, LIGHT, STEEL, WHITE, iso, pts } from "./kit";

export const label = "A schematic of a long factory with a six-bay sawtooth roof and a chimney, standing on an empty floor: the roof lights brighten one bay after another.";

/* One long factory under a sawtooth roof, six bays in a row, on the outline of the empty floor it was built on. */

const BAYS = 6;
/** The far and near long walls. */
const Y0 = 0.8;
const Y1 = 3.2;
/** Eaves height, and the top of each roof tooth. */
const WALL = 1;
const PEAK = 1.7;
/** The bay picked out in white: the nearest one. */
const KEY = BAYS - 1;
/** The roof lights: a pane set into each glazed face, split by mullions. */
const PANE = { y0: 1, y1: 3, z0: WALL + 0.1, z1: WALL + 0.6 };
const MULLIONS = [1.5, 2, 2.5];
/** The door on the near wall. */
const DOOR = { x: 2.2, w: 0.6, h: 0.5 };
/** The chimney, behind the first bay. */
const STACK = { x: 0, y: 0.3, s: 0.32, h: 2.7 };

type V = [number, number, number];
const poly = (...v: V[]) => pts(...v.map((p) => iso(...p)));

export default function SixDivisions() {
  return (
    // Nudged down so the drawing sits in the middle of the frame.
    <g transform="translate(0 3)">
      {/* The empty floor, marked out. */}
      <Flat
        points={[
          [-0.4, -0.1, 0],
          [6.4, -0.1, 0],
          [6.4, 4.1, 0],
          [-0.4, 4.1, 0],
        ]}
        stroke={FAINT}
        dash="2 4"
      />

      {/* The chimney, rising behind the far end, with a band near its top. */}
      <Box x={STACK.x} y={STACK.y} z={0} w={STACK.s} d={STACK.s} h={STACK.h} />
      <Seg a={[STACK.x, STACK.y + STACK.s, STACK.h - 0.25]} b={[STACK.x + STACK.s, STACK.y + STACK.s, STACK.h - 0.25]} stroke={STEEL} />
      <Seg a={[STACK.x + STACK.s, STACK.y + STACK.s, STACK.h - 0.25]} b={[STACK.x + STACK.s, STACK.y, STACK.h - 0.25]} stroke={STEEL} />

      {/* The bays, far to near. Each is a roof slope, a glazed face and its slice of the near wall. */}
      {Array.from({ length: BAYS }, (_, i) => {
        const key = i === KEY;
        // The last bay shows its whole end wall. The others show only the glazing above the next roof.
        const foot = key ? 0 : WALL;
        return (
          <g key={i} stroke={key ? WHITE : STEEL} strokeWidth={key ? 1.5 : 1.25} strokeLinejoin="round">
            <polygon points={poly([i, Y0, WALL], [i + 1, Y0, PEAK], [i + 1, Y1, PEAK], [i, Y1, WALL])} fill={FACE.top} />
            <polygon points={poly([i + 1, Y0, foot], [i + 1, Y1, foot], [i + 1, Y1, PEAK], [i + 1, Y0, PEAK])} fill={FACE.right} />
            <polygon points={poly([i, Y1, 0], [i + 1, Y1, 0], [i + 1, Y1, PEAK], [i, Y1, WALL])} fill={FACE.left} />
            {/* The roof lights. They brighten in turn down the building. */}
            <Pulse n={i * 2} t={6} o={0.2}>
              <polygon
                points={poly([i + 1, PANE.y0, PANE.z0], [i + 1, PANE.y1, PANE.z0], [i + 1, PANE.y1, PANE.z1], [i + 1, PANE.y0, PANE.z1])}
                fill={LIGHT}
                fillOpacity="0.14"
                stroke={LIGHT}
                strokeWidth="1"
              />
              {MULLIONS.map((y) => (
                <Seg key={y} a={[i + 1, y, PANE.z0]} b={[i + 1, y, PANE.z1]} stroke={LIGHT} />
              ))}
            </Pulse>
          </g>
        );
      })}

      {/* The door on the near wall, with the amber lintel over it. */}
      <polyline
        points={poly([DOOR.x, Y1, 0], [DOOR.x, Y1, DOOR.h], [DOOR.x + DOOR.w, Y1, DOOR.h], [DOOR.x + DOOR.w, Y1, 0])}
        fill={FACE.right}
        stroke={STEEL}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <Tag x={DOOR.x} y={Y1} z={DOOR.h} w={DOOR.w} />
    </g>
  );
}
