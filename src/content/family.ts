import base from "./family/base.json";
import chapterFile from "./family/chapters.json";
import serviceFile from "./family/service.json";
import peopleExtra from "./family/people-extra.json";
import sourcesExtra from "./family/sources-extra.json";
import sourcesPeople from "./family/sources-people.json";
import docsJson from "./family/docs.json";
import ownFile from "./family/own-service.json";
import lineageFile from "./family/lineage.json";

/** How sure one parent-to-child link is. It grades that link alone, never the whole line behind it. */
export type Grade = "H" | "M" | "L";

export type Person = {
  name: string;
  born?: string;
  died?: string;
  note?: string;
  /** One or two plain sentences on who this was, for the tree. */
  blurb?: string;
  /** A short biography for the tree: two or three brief paragraphs. */
  bio?: string[];
  /** Up to three quick facts for the tree: a label and a value, such as ["Work", "Jeweler"]. */
  facts?: [string, string][];
  grade?: Grade;
  /** Why the link to this person's child is graded as it is. */
  why?: string;
  /** The Old World place this person, or their family, came from. */
  origin?: string;
  sources?: string[];
  /** A living relative: named, with no dates, notes or pictures. */
  living?: boolean;
};
export type Photo = { id: number; src: string; w: number; h: number; title: string; date: string; note: string; credit: string; url: string; licence: string; people: number[] };
export type RecordScan = { id: string; credit: string; src: string; w: number; h: number; title: string; date: string; ref: string; rights: string; url: string; note: string };
/** A citation. Family testimony has no link. */
export type Source = { title: string; url: string | null };

export type Block =
  | { p: string; s?: string[] }
  | { photo: number; caption: string }
  | { record: string; caption: string }
  | { pull: string }
  /** A strip of quick facts: label and value pairs. */
  | { facts: [string, string][] }
  /** A short boxed aside: a surprising detail, or what is not yet known. */
  | { aside: string; title: string };
export type Chapter = {
  slug: string;
  title: string;
  era: string;
  place: string;
  teaser: string;
  cover: { photo: number } | { record: string };
  people: number[];
  sections: { heading: string; blocks: Block[] }[];
};
export type ServiceEntry = {
  /** Position in the tree, when the person is a direct ancestor. */
  n?: number;
  name?: string;
  relation?: string;
  /** A sibling or uncle, not a direct ancestor. */
  collateral?: boolean;
  branch: string;
  dates: string;
  detail: string;
  grade: Grade;
  photo?: number;
  sources?: string[];
};
export type ServiceEra = { id: string; war: string; years: string; note?: string; entries: ServiceEntry[] };

/** The handoff’s people, with the later research laid over them: corrections, new ancestors, and a short life for each. */
export const people: Record<string, Person> = { ...(base.people as unknown as Record<string, Person>) };
for (const [n, extra] of Object.entries(peopleExtra as unknown as Record<string, Partial<Person>>)) {
  // A living relative stays a name only, whatever the research files say.
  if (people[n]?.living) continue;
  people[n] = { ...(people[n] ?? { name: "" }), ...extra };
}
export const photos = base.photos as Photo[];
export const records = base.records as RecordScan[];
export const sources: Record<string, Source> = { ...(base.sources as unknown as Record<string, Source>), ...(sourcesExtra as Record<string, Source>), ...(sourcesPeople as Record<string, Source>) };

/** A line of descent too long for the fan: one person per generation, nearest first. */
export type LineStep = { name: string; years: string; relation: string; grade?: Grade; blurb: string; notable?: boolean; n?: number };
export type Lineage = { id: string; title: string; intro: string; steps: LineStep[] };
/** Someone a history book would name: an ancestor, a cousin, or a family legend the records do not support. */
export type Notable = { name: string; years: string; kind: "ancestor" | "cousin" | "legend"; known: string; how: string; grade?: Grade; record?: string; n?: number; sources?: string[] };
export const lineages = lineageFile.lines as unknown as Lineage[];
export const notables = ((lineageFile as unknown as { notables?: Notable[] }).notables ?? []) as Notable[];
export const chapters = chapterFile.chapters as unknown as Chapter[];
export const service = serviceFile.eras as unknown as ServiceEra[];

export const photo = (id: number) => photos.find((p) => p.id === id);
export const record = (id: string) => records.find((r) => r.id === id);

/** Generations back from Derek: his parents are 1, grandparents 2. */
export const generation = (n: number) => Math.floor(Math.log2(n));

/** The four grandparents' lines, by the grandparent each person descends to. */
export const LINES = [
  { id: "belfield", label: "Belfield", color: "#e3a008" },
  { id: "ryll", label: "Ryll and Neville", color: "#d9925e" },
  { id: "mccollum", label: "McCollum", color: "#91c8d9" },
  { id: "brasher", label: "Brasher", color: "#a9b98a" },
] as const;
export function line(n: number) {
  if (n < 4) return LINES[n === 3 ? 2 : 0];
  let k = n;
  while (k > 7) k = Math.floor(k / 2);
  return LINES[k - 4];
}

/** "Great-great-grandfather" and the like, from a place in the tree. Even numbers are fathers. */
export function relation(n: number) {
  if (n === 1) return "Derek";
  const g = generation(n);
  const who = n % 2 === 0 ? "father" : "mother";
  if (g === 1) return who[0].toUpperCase() + who.slice(1);
  if (g === 2) return `Grand${who}`;
  if (g === 3) return `Great-grand${who}`;
  if (g === 4) return `Great-great-grand${who}`;
  return `${g - 2}× great-grand${who}`;
}

export const years = (p: Person) => (p.born || p.died ? `${p.born ?? "?"}–${p.died ?? ""}` : "");
export const GRADES: Record<Grade, string> = { H: "Well documented", M: "Probable", L: "Unproved" };

/** The picture a chapter is shown with. */
export function cover(c: Chapter) {
  const img = "photo" in c.cover ? photo(c.cover.photo) : record(c.cover.record);
  return img ? { src: img.src, alt: img.title, w: img.w, h: img.h } : null;
}

/** A portrait of a notable person from Wikimedia Commons, with its credit. */
export type Portrait = { src: string; w: number; h: number; title: string; credit: string; licence: string; licenceUrl: string; source: string; note: string };
const portraits = ((base as unknown as { portraits?: Record<string, Portrait> }).portraits ?? {}) as Record<string, Portrait>;
/** Which portrait goes with which name. A name with no picture of its own gets none: nobody stands in for anybody. */
const FACES: [RegExp, string][] = [
  [/Chaloner the elder/, "sir-thomas-chaloner-elder"],
  [/Chaloner the younger/, "sir-thomas-chaloner-younger"],
  [/Thomas Chaloner and James/, "thomas-chaloner-regicide"],
  [/William Fairfax of Steeton/, "sir-william-fairfax-of-steeton"],
  [/3rd Lord Fairfax/, "thomas-fairfax-3rd-lord-fairfax"],
  [/Edward Hawke/, "admiral-edward-hawke"],
  [/Charles Howard/, "charles-howard-1st-earl-of-nottingham"],
  [/Carter Braxton/, "carter-braxton"],
  [/William Henry Harrison/, "william-henry-harrison"],
  [/Robert E\. Lee/, "robert-e-lee"],
  [/John Page/, "gov-john-page"],
  [/Landon Carter/, "landon-carter-of-sabine-hall"],
  [/Benjamin Tasker Jr/, "benjamin-tasker-jr"],
  [/Meriwether Smith/, "meriwether-smith"],
  [/John Randolph/, "john-randolph-of-roanoke"],
  [/Thomas Nelson/, "thomas-nelson-jr"],
  [/Benjamin Ogle/, "gov-benjamin-ogle"],
  [/King.*Carter|Robert Carter I\b(?!I)/, "king-carter"],
  [/Meriwether Lewis/, "meriwether-lewis"],
  [/Thomas ap Catesby Jones/, "thomas-ap-catesby-jones"],
  [/Catesby ap Roger Jones/, "catesby-ap-roger-jones"],
  [/Benjamin Tasker/, "benjamin-tasker"],
  [/Frances (Ann )?Tasker/, "frances-tasker-carter"],
  [/John Carter/, "john-carter"],
  [/Ephraim Brasher/, "ephraim-brasher"],
  [/Mark Catesby/, "mark-catesby"],
  [/Leedstown|John and Thomas Belfield|Thomas Belfield and/, "leedstown"],
];
export function face(p: Notable): { src: string; alt: string; credit: string } | null {
  if (p.record) {
    const r = record(p.record);
    if (r) return { src: r.src, alt: r.title, credit: r.credit };
  }
  const hit = FACES.find(([re]) => re.test(p.name));
  const img = hit && portraits[hit[1]];
  return img ? { src: img.src, alt: img.title, credit: [img.title, img.credit, img.licence].filter(Boolean).join(" · ") } : null;
}

/** Derek’s own service, in his own photographs and one video. */
export type OwnShot = { src: string; video?: string; w: number; h: number; date: string; title: string; caption: string };
export const ownService = ownFile as { intro: string; items: OwnShot[] };

/** A copy of an original record kept on this site, so the evidence does not depend on an outside link. */
export type Doc = { full: string; w: number; h: number; detail?: string; dw?: number; dh?: number; pages?: string[]; holder?: string; rights?: string; redacted?: string; fetched?: string };
export const docs = docsJson as Record<string, Doc>;
/** Where a source opens: the copy on this site when there is one, the outside link otherwise. */
export const sourceHref = (k: string): string | undefined => (docs[k] ? `/side-quests/family-history/records/${k}/` : sources[k]?.url ?? undefined);

/* ------------------------------------------------------------------
   Finding things: every ancestor has a page, every copied record a
   place in the library, and each knows about the other.
   ------------------------------------------------------------------ */
export const HOME = "/side-quests/family-history/";
export const personHref = (n: number | string) => `${HOME}people/${n}/`;
export const recordHref = (k: string) => `${HOME}records/${k}/`;

/** Ancestors with a page of their own: everyone but Derek and the living, nearest first. */
export const ancestors = Object.keys(people)
  .map(Number)
  .filter((n) => n > 1 && !people[n].living && people[n].name)
  .sort((a, b) => a - b);

/** Photographs that actually show the person. Everything else tagged to them is setting. */
const FACE: Record<number, number> = { 8: 0, 9: 1, 16: 2, 12: 3, 11: 4, 23: 17, 263: 53 };
/** A likeness of the person: a family photograph, or the portrait on their notable card. */
/** Ancestors with a painted or carved likeness of their own. */
const LIKENESS: Record<number, string> = { 16876: "sir-thomas-chaloner-elder", 8438: "sir-thomas-chaloner-younger", 4218: "sir-william-fairfax-of-steeton", 33750: "sir-robert-tyrwhitt" };
/** The credit line for an ancestor's portrait, where it is not a family photograph. */
export const portraitCredit = (n: number): string | undefined => {
  const img = portraits[LIKENESS[n]];
  if (img) return [img.title, img.credit, img.licence].filter(Boolean).join(" · ");
  const known = FACE[n] === undefined ? notables.find((p) => p.n === n) : undefined;
  return (known && face(known)?.credit) || undefined;
};
export function portraitOf(n: number): { src: string } | undefined {
  if (FACE[n] !== undefined) return photo(FACE[n]);
  if (portraits[LIKENESS[n]]) return portraits[LIKENESS[n]];
  const known = notables.find((p) => p.n === n);
  return (known && face(known)) || undefined;
}
export const settingOf = (n: number) => photos.filter((p) => p.people.includes(n) && p.id !== FACE[n]);

export const servedAs = (n: number) => service.flatMap((e) => e.entries.filter((x) => x.n === n).map((x) => ({ ...x, war: e.war })));
export const chaptersOf = (n: number) => chapters.filter((c) => c.people.includes(n));
/** A person's sources that have a copy on this site. */
export const docsOf = (n: number) => (people[n]?.sources ?? []).filter((k) => docs[k] && sources[k]);
/** The ancestors whose cards cite a record. */
export const citedBy = (k: string) => ancestors.filter((n) => people[n].sources?.includes(k));

export const GENERATIONS = ["", "Parents", "Grandparents", "Great-grandparents", "2× great-grandparents", "3× great-grandparents", "4× great-grandparents", "5× great-grandparents", "6× great-grandparents", "7× great-grandparents"];

/** Two letters for someone with no photograph. */
export function initials(name: string) {
  const parts = name.replace(/[“”"()]/g, "").replace(/\b(Sr|Jr|Dr|Capt|Maj|Col)\.?/g, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export type DocKind = "census" | "military" | "family" | "print" | "picture";
export const DOC_KINDS: Record<DocKind, string> = { census: "Census pages", military: "Military files", family: "Courts, Bibles and certificates", print: "Books and newspapers", picture: "Maps and photographs" };
export function docKind(k: string): DocKind {
  const t = sources[k]?.title ?? "";
  if (/census|Soundex|^NARA · \d{4} /i.test(t)) return "census";
  if (/service record|pension|draft|morning report|muster|Ranger service|headstone|Veterans Administration|Heitman|audited claim/i.test(t)) return "military";
  if (/chancery|Bible|death certificate|decree/i.test(t)) return "family";
  if (/map|HABS|Wikimedia|Air Force|oil well|powerhouse|panorama|Phantom|Cope North/i.test(t)) return "picture";
  return "print";
}
/** A catalogue title cut down to what a card can hold. */
export function shortTitle(title: string) {
  return title
    .replace(/^(NARA|TSLAC|Library of Congress|Texas State Library|Wikimedia Commons|Heitman|L\. H\. Jones) · /, "")
    .replace(/\s*\((National Archives|Library of Virginia|Texas State Library|Missouri State Archives)[^)]*\)?.*$/, "")
    .replace(/,? (district|ED ?|sheet|page|lines?|Precinct|Ward|T\d+|NARA|image|family \d|stamped|whole no)\b.*?(?= · |$)/i, "")
    .replace(/ · (LC-DIG|U\.S\. Air Force|Public domain|No known|TSgt|Texas State Archives).*$/, "")
    .trim();
}
/** The year a record was made, read from its title, for sorting the library. */
export const docYear = (k: string) => +(sources[k]?.title.match(/\b(1[6-9]\d\d)\b/)?.[1] ?? 9999);
