import type { Metadata } from "next";
import Schematic from "@/components/Schematic";
import Link from "next/link";
import { Reveal } from "@/components/primitives";
import { Arrow } from "@/components/Doors";
import { essays, formatDate } from "@/content/blog";
import { site } from "@/content/site";
import { openGraph } from "@/lib/social";

const description = "Essays by Derek Belfield on AI, work, and raising kids in the age of AI.";

export const metadata: Metadata = {
  alternates: { canonical: "/blog/" },
  title: "Blog",
  description,
  openGraph: openGraph({ title: `Blog · ${site.name}`, description, path: "/blog/" }),
};

export default function BlogPage() {
  // Newest first.
  const list = [...essays].sort((a, b) => b.published.localeCompare(a.published));
  return (
    <div className="home-surface">
      <section className="mx-auto w-full max-w-[1280px] px-6 pb-20 pt-28 md:px-8 md:pt-36">
        <h1 className="home-display text-5xl font-medium leading-[1.05] md:text-[4.25rem]">Blog</h1>
        <ol className="mt-10 grid gap-5 md:mt-14">
          {list.map((e, i) => (
            <li key={e.slug}>
              <Reveal delay={i * 0.05}>
                <Link
                  href={`/blog/${e.slug}/`}
                  className="home-raised home-lift group grid overflow-hidden rounded-[28px] transition-[translate,border-color] duration-300 hover:-translate-y-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
                >
                  {e.art ? (
                    <span className="flex items-center justify-center px-6 py-6">
                      <Schematic id={e.art} className="max-w-[300px] md:max-w-[420px]" />
                    </span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- static export serves images as-is
                    <img src={e.cover.src} alt="" width={e.cover.width} height={e.cover.height} className="block h-auto w-full lg:h-full lg:object-cover" />
                  )}
                  <span className="flex flex-col justify-center gap-2 px-6 py-6 md:px-8">
                    <span className="text-[13px] text-[#9AA6B0]">{formatDate(e.published)}</span>
                    <span className="home-display text-3xl font-medium leading-tight md:text-4xl">{e.title}</span>
                    <span className="text-[15px] text-[#C9D1D8]">{e.description}</span>
                    <Arrow className="mt-2 h-5 w-5 text-[#9AA6B0] transition-[translate,color] group-hover:translate-x-1 group-hover:text-[#9AA6B0]" />
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
