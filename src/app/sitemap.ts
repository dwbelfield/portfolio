import type { MetadataRoute } from "next";
import { caseStudies, studyHref } from "@/content/caseStudies";
import { site, chapters } from "@/content/site";
import { essays } from "@/content/blog";
import { chapters as familyChapters } from "@/content/family";

export const dynamic = "force-static";

/** Built from the route list and the content model so it cannot drift from the site. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const top = ["/", "/work/", "/about/", "/blog/", "/consulting/", "/book/", "/side-quests/perfect-house/", "/side-quests/family-history/", "/side-quests/family-history/people/", "/side-quests/family-history/records/"].map((path, i) => ({
    url: `${site.url}${path}`,
    lastModified,
    changeFrequency: "monthly" as const,
    priority: i === 0 ? 1 : 0.8,
  }));
  const work = chapters.map((c) => ({
    url: `${site.url}/work/${c.slug}/`,
    lastModified,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));
  const studies = caseStudies
    .filter((s) => !s.draft)
    .map((s) => ({
      url: `${site.url}${studyHref(s)}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    }));
  const blog = essays.map((e) => ({
    url: `${site.url}/blog/${e.slug}/`,
    lastModified: new Date(`${e.published}T12:00:00Z`),
    changeFrequency: "yearly" as const,
    priority: 0.6,
  }));
  const family = familyChapters.map((c) => ({
    url: `${site.url}/side-quests/family-history/${c.slug}/`,
    lastModified,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));
  return [...top, ...work, ...studies, ...blog, ...family];
}
