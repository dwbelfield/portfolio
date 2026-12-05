import Link from "next/link";
import { Arrow } from "@/components/Doors";

export default function NotFound() {
  return (
    <section data-notfound className="home-surface flex flex-1 items-center">
      <div className="mx-auto w-full max-w-[1280px] px-6 py-32 md:px-8">
        <p className="text-[13px] text-[#9AA6B0]">404</p>
        <h1 className="home-display mt-4 text-5xl font-medium leading-[1.05]">
          Nothing here<span className="text-[#7F8B95]">.</span>
        </h1>
        <div className="mt-8">
          <Link href="/" className="home-button inline-flex min-h-[52px] items-center gap-3 rounded-full px-6 font-medium">
            Back to the start <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}
