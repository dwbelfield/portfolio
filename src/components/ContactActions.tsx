import Link from "next/link";
import ResumeMenu from "./ResumeMenu";
import { site } from "@/content/site";

const pill = "inline-flex min-h-12 items-center rounded-full px-6 font-medium transition-colors";
const outline = `${pill} border border-white/15 text-fg hover:border-white/40`;

/**
 * The three ways to take the next step: book a call, send an email, or
 * download a resume. The home page's hero and the footer of every page both
 * carry them. They render as bare siblings, so the row they sit in lays them
 * out; `up` and `menuClassName` place the resume list (see ResumeMenu).
 */
export default function ContactActions({ up, menuClassName }: { up?: boolean; menuClassName?: string }) {
  return (
    <>
      <Link href="/book/" className={`${pill} bg-[#F5F6F7] text-[#111315] hover:bg-white`}>
        Book a call
      </Link>
      <a href={`mailto:${site.email}`} className={outline}>
        Email me
      </a>
      <ResumeMenu className={`${outline} gap-2.5`} up={up} menuClassName={menuClassName} />
    </>
  );
}
