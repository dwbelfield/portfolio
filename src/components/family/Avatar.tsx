import Image from "next/image";
import { initials, line, people, portraitOf } from "@/content/family";

/** A face when there is a photograph of the person; otherwise their initials on their line's colour. Nobody stands in for anybody. */
export default function Avatar({ n, className = "", sizes = "160px", text = "text-3xl" }: { n: number; className?: string; sizes?: string; text?: string }) {
  const img = portraitOf(n);
  const c = line(n).color;
  return (
    <span className={`relative block overflow-hidden ${className}`} style={{ background: `linear-gradient(150deg, ${c}38, ${c}0d 70%)`, boxShadow: `inset 0 0 0 1px ${c}40` }}>
      {img ? (
        <Image src={img.src} alt="" fill sizes={sizes} className="object-cover object-top" />
      ) : (
        <span className={`fam-serif absolute inset-0 flex items-center justify-center italic ${text}`} style={{ color: c }} aria-hidden="true">
          {initials(people[n].name)}
        </span>
      )}
    </span>
  );
}
