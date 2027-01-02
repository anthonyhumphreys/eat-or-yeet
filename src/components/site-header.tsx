import { Search } from "lucide-react";
import Link from "next/link";

import { BrandTile } from "@/components/brand-logo";
import { LocationSelect } from "@/components/location-select";

const navLink = "inline-flex min-h-10 items-center rounded-full px-2 sm:px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function SiteHeader() {
  return (
    <header className="border-b bg-background">
      <nav aria-label="Main navigation" className="page-shell flex h-16 items-center gap-1 sm:gap-2 lg:gap-3">
        <Link href="/" className="mr-auto flex min-h-11 items-center gap-2.5 rounded-xl pr-1 text-[1.0625rem] font-black tracking-tight focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="Eat or Yeet home">
          <BrandTile className="size-9" />
          <span className="hidden min-[480px]:inline">Eat or Yeet</span>
        </Link>
        <Link className={navLink} prefetch={false} href="/explore">Explore</Link>
        <LocationSelect />
        <Link
          href="/search"
          className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-3.5 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-4"
        >
          <Search className="hidden size-4 sm:block" aria-hidden />
          Search
        </Link>
      </nav>
    </header>
  );
}
