import { AMBER, Box, FACE, FAINT, Flat, Move, STEEL, WHITE, iso, type P } from "./kit";

export const label = "A schematic of a rocket on a launch table, drawn apart in three stages with a pointed nose, and one small planet high to the right.";

/* A rocket on its launch table, taken apart along its axis: engine, body and nose. The upper stages start seated, lift apart, hold and reseat. */

/** The axis the three stages share, and the body radius, in world units. */
const AXIS = { x: 3, y: 2 };
const R = 0.75;
/** Heights from the table top up. Each stage rests 0.45 above the one below it. */
const Z = { table: -1, engine: -0.55, engineTop: 0.35, body: 0.8, bodyTop: 2.7, nose: 3.15, apex: 4.75 };
/** That gap in screen units: how far a stage comes down to reseat. */
const LIFT = 11.7;
/** The fins stand on the table, stop short of the engine's top edge, and reach this far from the axis. */
const FIN = { top: 0.2, reach: 1.45 };

const r1 = (n: number) => Math.round(n * 10) / 10;
/** The axis on screen: its x, and its y at height z. */
const CX = iso(AXIS.x, AXIS.y, 0)[0];
const ay = (z: number) => r1(iso(AXIS.x, AXIS.y, z)[1]);
/** The screen radii of a flat circle of world radius r. */
const radii = (r: number): P => [r1(r * 31.82), r1(r * 18.38)];

/** An upright cylinder on the axis from z0 to z1: its side, its bottom front edge and its top. */
function Cyl({ z0, z1, r = R }: { z0: number; z1: number; r?: number }) {
  const [rx, ry] = radii(r);
  const left = r1(CX - rx);
  const right = r1(CX + rx);
  const top = ay(z1);
  const bottom = ay(z0);
  return (
    <g stroke={STEEL} strokeWidth="1.25" strokeLinejoin="round">
      <path d={`M${left},${top} L${left},${bottom} A${rx},${ry} 0 0 0 ${right},${bottom} L${right},${top}`} fill={FACE.left} />
      <ellipse cx={CX} cy={top} rx={rx} ry={ry} fill={FACE.top} />
    </g>
  );
}

/** Dashed ties down the two edges of the body, across the gap between two stages. */
function Ties({ z0, z1 }: { z0: number; z1: number }) {
  const [rx] = radii(R);
  return (
    <g stroke={FAINT} strokeWidth="1" strokeDasharray="2 3" strokeLinecap="round">
      {[-rx, rx].map((dx) => (
        <line key={dx} x1={r1(CX + dx)} y1={ay(z0)} x2={r1(CX + dx)} y2={ay(z1)} />
      ))}
    </g>
  );
}

/** A fin pointing along (dx, dy): a triangle from the engine's side down to the table. */
function Fin({ dx, dy }: { dx: number; dy: number }) {
  const root: P = [AXIS.x + dx * R, AXIS.y + dy * R];
  const tip: P = [AXIS.x + dx * FIN.reach, AXIS.y + dy * FIN.reach];
  return (
    <Flat
      points={[
        [...root, FIN.top],
        [...tip, Z.table],
        [...root, Z.table],
      ]}
      fill={dy === 0 ? FACE.left : FACE.right}
      width={1.25}
    />
  );
}

/** The nose cone: straight sides from the apex, meeting the rim of its base where they touch it. */
function Nose() {
  const [rx, ry] = radii(R);
  const base = ay(Z.nose);
  const tip = ay(Z.apex);
  const up = (ry * ry) / (base - tip);
  const out = rx * Math.sqrt(1 - (up / ry) ** 2);
  const y = r1(base - up);
  const left = r1(CX - out);
  const right = r1(CX + out);
  return <path d={`M${left},${y} L${CX},${tip} L${right},${y} A${rx},${ry} 0 1 1 ${left},${y} Z`} fill={FACE.left} stroke={WHITE} strokeWidth="1.5" strokeLinejoin="round" />;
}

export default function LastFrontier() {
  const [rx, ry] = radii(R);
  return (
    <>
      {/* The launch table, wide enough for the fins to stand on. */}
      <Box x={1.3} y={0.3} z={-1.3} w={3.4} d={3.4} h={0.3} />

      {/* The ties across the two gaps. The upper pair rides with the nose, so it always spans from the nose down to the body. */}
      <Ties z0={Z.engineTop} z1={Z.body} />
      <Move y={LIFT * 2} o={1}>
        <Ties z0={Z.bodyTop} z1={Z.nose} />
      </Move>

      {/* The engine stage, which stays put: the two far fins, the nozzle, the casing, then the two near fins. */}
      <Fin dx={-1} dy={0} />
      <Fin dx={0} dy={-1} />
      <Cyl z0={Z.table} z1={Z.engine} r={0.45} />
      <Cyl z0={Z.engine} z1={Z.engineTop} />
      <Fin dx={1} dy={0} />
      <Fin dx={0} dy={1} />

      {/* The body stage, with one band and a porthole on its near side. */}
      <Move y={LIFT} o={1}>
        <Cyl z0={Z.body} z1={Z.bodyTop} />
        <path d={`M${r1(CX - rx)},${ay(1.2)} A${rx},${ry} 0 0 0 ${r1(CX + rx)},${ay(1.2)}`} fill="none" stroke={STEEL} strokeWidth="1" />
        <ellipse cx={CX} cy={r1(ay(1.95) + ry)} rx="5.5" ry="4.5" fill={FACE.right} stroke={STEEL} strokeWidth="1.25" />
      </Move>

      {/* The nose cone: the one white part. */}
      <Move y={LIFT * 2} o={1}>
        <Nose />
      </Move>

      {/* The planet it is pointed toward: the one amber mark. */}
      <circle cx="298" cy="58" r="6" fill={AMBER} />

      {/* Three faint stars. */}
      {(
        [
          [110, 86],
          [82, 148],
          [316, 132],
        ] as P[]
      ).map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill={FAINT} />
      ))}
    </>
  );
}
