import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import HouseFrame from "@/components/HouseFrame";
import { site } from "@/content/site";
import { openGraph } from "@/lib/social";

const description =
  "A family house I designed with Claude, from a first rough plan to a 3D model you can walk through: floor plans, systems and a cost estimate.";

export const metadata: Metadata = {
  alternates: { canonical: "/side-quests/perfect-house/" },
  title: "Designing the perfect house",
  description,
  openGraph: openGraph({ title: `Designing the perfect house · ${site.name}`, description, path: "/side-quests/perfect-house/" }),
};

const WRAP = "mx-auto w-full max-w-[1216px] px-6 md:px-8";
const LABEL = "text-[13px] uppercase tracking-[0.06em] text-[#7F8B95]";

/** The house in four figures. They restate what the plans and the estimate below work out; change them together. */
const figures = [
  { to: "6,896", text: "square feet of living area, on two floors" },
  { to: "6", text: "bedrooms, with a ground-floor wing for parents" },
  { to: "59", text: "rooms and outdoor spaces you can walk into" },
  { to: "$3.98M", text: "rough cost to build, before land" },
];

export default function PerfectHousePage() {
  return (
    <div className="home-surface">
      <div className={`${WRAP} pb-8`}>
        {/* What this is, beside the house at dusk. */}
        <header className="grid gap-x-16 gap-y-12 pt-32 md:pt-40 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)] lg:items-center">
          <div>
            <p className={LABEL}>
              <Link href="/#side-quests" className="transition-colors hover:text-fg">
                Fun side quests
              </Link>
            </p>
            <h1 className="home-display mt-4 text-[2.5rem] font-medium leading-[1.08] md:text-[3.5rem]">Designing the perfect house</h1>
            <div className="mt-7 flex max-w-[640px] flex-col gap-5 text-lg leading-[1.5] text-[#9AA6B0] md:text-xl">
              <p>
                I wanted to see how far I could take a house with <b className="font-medium text-fg">Claude</b> and no architect: a
                Japanese and Scandinavian family home in <b className="font-medium text-fg">concrete</b>, shaped like an H around two courts.
              </p>
              <p>
                It started as a rough plan and a list of what my family needs. Round by round it became a model you can{" "}
                <b className="font-medium text-fg">walk through</b>, with plans, systems and a cost estimate.
              </p>
            </div>
          </div>
          <div className="home-raised relative aspect-[8/5] w-full overflow-hidden rounded-[28px]">
            <Image
              src="/media/side-quests/perfect-house-pool.jpg"
              alt="The back of the house at dusk: the pool, the covered outdoor room and the lit kitchen"
              fill
              priority
              sizes="(min-width: 1024px) 520px, 92vw"
              className="object-cover"
            />
          </div>
        </header>

        {/* The house in four figures, on hairlines. */}
        <ul className="mt-16 grid grid-cols-2 gap-x-4 gap-y-8 md:mt-24 lg:grid-cols-4">
          {figures.map((f) => (
            <li key={f.text} className="border-t border-white/[0.1] pt-4">
              <span className="home-display text-2xl font-medium leading-none md:text-[1.9rem]">{f.to}</span>
              <span className="mt-3 block text-[13px] leading-snug text-[#9AA6B0]">{f.text}</span>
            </li>
          ))}
        </ul>

        {/* The house itself: the walkthrough, then the plans, the systems and the estimate. */}
        <div className="mt-24 md:mt-32">
          <HouseFrame />
        </div>

        <p className="mt-16 max-w-[70ch] text-[13px] leading-relaxed text-[#7F8B95] md:mt-24">
          Concept plans, not permit drawings. An architect and an engineer would turn them into something a builder can price and a city can
          approve.
        </p>
      </div>
    </div>
  );
}
