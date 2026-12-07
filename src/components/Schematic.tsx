import { H, W } from "./schematics/kit";
import PartsBacklog, { label as partsBacklog } from "./schematics/PartsBacklog";
import CardTesting, { label as cardTesting } from "./schematics/CardTesting";
import SixDivisions, { label as sixDivisions } from "./schematics/SixDivisions";
import AiPlatform, { label as aiPlatform } from "./schematics/AiPlatform";
import LastFrontier, { label as lastFrontier } from "./schematics/LastFrontier";
import SupportAtScale, { label as supportAtScale } from "./schematics/SupportAtScale";
import PurchasingTurnaround, { label as purchasingTurnaround } from "./schematics/PurchasingTurnaround";
import WhoHoldsTheRope, { label as whoHoldsTheRope } from "./schematics/WhoHoldsTheRope";
import RingOfGyges, { label as ringOfGyges } from "./schematics/RingOfGyges";
import Panopticon, { PanopticonOpen, label as panopticon, openLabel as panopticonOpen } from "./schematics/Panopticon";
import InProgress, { label as inProgress } from "./schematics/InProgress";

/**
 * Line schematics for case studies and essays: one drawing per story, in
 * isometric view in thin steel lines, with one part picked out in white, a
 * single amber mark, and a slow loop of motion. Each drawing is its own file
 * under ./schematics, built from the kit there. The resting drawing is the
 * finished picture, so with reduced motion it is whole and still.
 */
const DRAWINGS = {
  "parts-backlog": { label: partsBacklog, draw: PartsBacklog },
  "card-testing": { label: cardTesting, draw: CardTesting },
  "six-divisions": { label: sixDivisions, draw: SixDivisions },
  "ai-platform": { label: aiPlatform, draw: AiPlatform },
  "last-frontier": { label: lastFrontier, draw: LastFrontier },
  "support-at-scale": { label: supportAtScale, draw: SupportAtScale },
  "purchasing-turnaround": { label: purchasingTurnaround, draw: PurchasingTurnaround },
  "who-holds-the-rope": { label: whoHoldsTheRope, draw: WhoHoldsTheRope },
  "ring-of-gyges": { label: ringOfGyges, draw: RingOfGyges },
  /** Drawn inside an essay, not for a card. */
  panopticon: { label: panopticon, draw: Panopticon },
  "panopticon-open": { label: panopticonOpen, draw: PanopticonOpen },
  /** Not a story: the stand-in for one not yet written. */
  "in-progress": { label: inProgress, draw: InProgress },
} satisfies Record<string, { label: string; draw: () => React.ReactElement }>;

export type SchematicId = keyof typeof DRAWINGS;

export default function Schematic({ id, className = "" }: { id: SchematicId; className?: string }) {
  const { label, draw: Draw } = DRAWINGS[id];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={`schem block h-auto w-full ${className}`} fill="none">
      <Draw />
    </svg>
  );
}
