import type { Metadata } from "next";
import { site } from "@/content/site";

/** The home page's card. Every page that is not an essay shows it when its link is posted or pasted. */
export const homeCard = { url: "/og.png", width: 1200, height: 630, alt: `${site.name}: ${site.title}` };

/**
 * The Open Graph tags for a page.
 *
 * Next replaces the layout's whole `openGraph` when a page sets its own, so a page that only wanted its own title
 * lost the picture, the type and the site name with it. Build a page's `openGraph` here and it keeps all three.
 * An essay has its own card and passes it as `images` after spreading this.
 */
/** The family history's own card: its header, for every page under it. */
export const familyCard = { url: "/media/side-quests/family-history-og.png", width: 1200, height: 630, alt: "Three centuries of an American family: six family portraits, from 1753 to the 1960s" };

export function openGraph(page: { title: string; description: string; path: string; image?: typeof homeCard }): NonNullable<Metadata["openGraph"]> {
  return {
    type: "website",
    siteName: site.name,
    title: page.title,
    description: page.description,
    url: `${site.url}${page.path}`,
    images: [page.image ?? homeCard],
  };
}
