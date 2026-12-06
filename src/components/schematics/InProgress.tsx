import { AMBER, Box, Drop, FAINT, LIGHT, Pulse, Seg, STEEL, WHITE, iso } from "./kit";

export const label = "A schematic of a tower crane lowering a block onto a stack of two, with more blocks waiting on the ground.";

/* A tower crane building a stack: the top block hangs from the hook, settles onto the stack, holds and lifts again. */

/** The mast's footprint, and how high it and the jib stand. */
const MAST = { x: 0.45, y: 1.55, side: 0.3, top: 3.6 };
/** The line the jib, the cable and the stack share. */
const LINE = MAST.y + MAST.side / 2;
/** The stack under the hook: three blocks of this size, the last one carried. */
const BLOCK = { x: 3.6, side: 1.2, h: 0.6 };
const STACK_TOP = BLOCK.h * 3;
/** How far the carried block lifts, in world units and in screen units. The cable above it is this long, so it slides up the fixed cable. */
const LIFT = 0.8;
const HOOK_X = BLOCK.x + BLOCK.side / 2;

/** The lattice on the two faces of the mast you can see. */
function Lattice() {
  const step = 0.45;
  const { x, y, side, top } = MAST;
  const rows = Array.from({ length: Math.floor(top / step) }, (_, i) => i * step);
  return (
    <>
      {rows.map((z, i) => (
        <g key={z}>
          <Seg a={[i % 2 ? x + side : x, y + side, z]} b={[i % 2 ? x : x + side, y + side, z + step]} />
          <Seg a={[x + side, i % 2 ? y : y + side, z]} b={[x + side, i % 2 ? y + side : y, z + step]} />
        </g>
      ))}
    </>
  );
}

export default function InProgress() {
  const peak = iso(MAST.x + MAST.side / 2, LINE, 4.3);
  return (
    <>
      {/* The ground plate. */}
      <Box x={-0.5} y={0.5} z={-0.3} w={6} d={3.1} h={0.3} />

      {/* The counterweight, behind the mast, then the mast and its lattice. */}
      <Box x={-0.35} y={LINE - 0.2} z={3.15} w={0.5} d={0.4} h={0.45} />
      <Box x={MAST.x} y={MAST.y} z={0} w={MAST.side} d={MAST.side} h={MAST.top} />
      <Lattice />

      {/* Blocks waiting their turn. */}
      <Box x={1.5} y={2.3} z={0} w={0.9} d={0.9} h={0.5} stroke={FAINT} />
      <Box x={2.5} y={2.5} z={0} w={0.9} d={0.9} h={0.5} stroke={FAINT} />

      {/* The stack so far. */}
      <Box x={BLOCK.x} y={LINE - BLOCK.side / 2} z={0} w={BLOCK.side} d={BLOCK.side} h={BLOCK.h} />
      <Box x={BLOCK.x} y={LINE - BLOCK.side / 2} z={BLOCK.h} w={BLOCK.side} d={BLOCK.side} h={BLOCK.h} />

      {/* The cable from the trolley down to where the hook stops when it lifts. */}
      <Seg a={[HOOK_X, LINE, MAST.top]} b={[HOOK_X, LINE, STACK_TOP + LIFT]} stroke={LIGHT} />

      {/* The block on the hook: the one white part. Its own length of cable rides up the fixed one. */}
      <Drop h={LIFT * 26}>
        <Box x={BLOCK.x} y={LINE - BLOCK.side / 2} z={BLOCK.h * 2} w={BLOCK.side} d={BLOCK.side} h={BLOCK.h} stroke={WHITE} width={1.5} />
        <Seg a={[HOOK_X, LINE, STACK_TOP]} b={[HOOK_X, LINE, STACK_TOP + LIFT]} stroke={LIGHT} />
      </Drop>

      {/* The trolley, then the jib over it, and the two tie rods from the peak. */}
      <Box x={HOOK_X - 0.2} y={LINE - 0.15} z={MAST.top - 0.15} w={0.4} d={0.3} h={0.15} />
      <Box x={-0.35} y={LINE - 0.125} z={MAST.top} w={5.5} d={0.25} h={0.18} stroke={LIGHT} />
      <Seg a={[MAST.x + MAST.side / 2, LINE, MAST.top + 0.18]} b={[MAST.x + MAST.side / 2, LINE, 4.3]} stroke={STEEL} width={1.25} />
      <Seg a={[MAST.x + MAST.side / 2, LINE, 4.3]} b={[3.4, LINE, MAST.top + 0.18]} stroke={STEEL} />
      <Seg a={[MAST.x + MAST.side / 2, LINE, 4.3]} b={[-0.2, LINE, MAST.top + 0.18]} stroke={STEEL} />

      {/* The lamp at the peak: the one amber mark. */}
      <Pulse t={2.5} o={0.25}>
        <circle cx={peak[0]} cy={peak[1]} r="3.5" fill={AMBER} />
      </Pulse>
    </>
  );
}
