import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Arrow } from "@/components/Doors";
import { docs, sources } from "@/content/family";

const HOME = "/side-quests/family-history/";

export function generateStaticParams() {
  return Object.keys(docs).map((record) => ({ record }));
}

export async function generateMetadata(props: PageProps<"/side-quests/family-history/records/[record]">): Promise<Metadata> {
  const { record } = await props.params;
  const s = sources[record];
  if (!s || !docs[record]) return {};
  return { title: { absolute: s.title }, description: `A copy of the original record: ${s.title}`, alternates: { canonical: `${HOME}records/${record}/` } };
}

/* A plain <img>: these are scans people zoom into, served as the files already are. */
function Scan({ src, alt, w, h }: { src: string; alt: string; w?: number; h?: number }) {
  return (
    <a href={src} className="block overflow-hidden rounded-2xl border border-white/10 bg-[#f4f1ea]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={w} height={h} loading="lazy" className="h-auto w-full" />
    </a>
  );
}

export default async function RecordPage(props: PageProps<"/side-quests/family-history/records/[record]">) {
  const { record } = await props.params;
  const d = docs[record];
  const s = sources[record];
  if (!d || !s) notFound();
  const pages = d.pages?.length ? d.pages : [d.full];

  return (
    <div className="home-surface">
      <article className="mx-auto w-full max-w-[1216px] px-6 pb-28 pt-32 md:px-8 md:pt-40">
        <Link href={HOME} className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[#9AA6B0] transition-colors hover:text-fg">
          <Arrow className="h-4 w-4 rotate-180" /> Three centuries of an American family
        </Link>
        <h1 className="fam-serif mt-6 max-w-[920px] text-[2rem] leading-[1.08] md:text-[3rem]">{s.title}</h1>
        <dl className="mt-8 grid max-w-[920px] gap-x-10 gap-y-4 text-sm text-[#9AA6B0] sm:grid-cols-2">
          {d.holder && (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.14em] text-[#6f7b85]">Original held by</dt>
              <dd className="mt-1 text-fg">{d.holder}</dd>
            </div>
          )}
          {d.rights && (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.14em] text-[#6f7b85]">Rights</dt>
              <dd className="mt-1 text-fg">{d.rights}</dd>
            </div>
          )}
          {d.redacted && (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.14em] text-[#6f7b85]">Covered</dt>
              <dd className="mt-1 text-fg">{d.redacted}</dd>
            </div>
          )}
          {s.url && (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.14em] text-[#6f7b85]">Where it came from</dt>
              <dd className="mt-1">
                <a href={s.url} target="_blank" rel="noreferrer" className="text-fg underline decoration-white/20 underline-offset-4 hover:text-accent">
                  Open the original source
                </a>
                {d.fetched && <span className="ml-2">copied {d.fetched}</span>}
              </dd>
            </div>
          )}
        </dl>

        {d.detail && (
          <section className="mt-12">
            <h2 className="home-display text-xl font-medium">The lines that matter</h2>
            <div className="mt-4">
              <Scan src={d.detail} alt={`Close view: ${s.title}`} w={d.dw} h={d.dh} />
            </div>
          </section>
        )}

        <section className="mt-12">
          <h2 className="home-display text-xl font-medium">{pages.length > 1 ? `All ${pages.length} pages` : "The whole page"}</h2>
          <p className="mt-2 text-sm text-[#9AA6B0]">Select an image to open it at full size.</p>
          <div className={`mt-4 grid gap-6 ${pages.length > 1 ? "md:grid-cols-2" : ""}`}>
            {pages.map((src, i) => (
              <Scan key={src} src={src} alt={`${s.title}${pages.length > 1 ? `, page ${i + 1}` : ""}`} w={pages.length > 1 ? undefined : d.w} h={pages.length > 1 ? undefined : d.h} />
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
