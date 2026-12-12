"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Earth, Network, History } from "lucide-react";

export function Navigation() {
  const path = usePathname();
  const links = [
    ["/explore", "Atlas", Earth, path === "/explore" || path.startsWith("/explore/cases/")],
    [
      "/explore/products",
      "Food connections",
      Network,
      path.startsWith("/explore/products") || path.startsWith("/explore/organisations/"),
    ],
    ["/explore/record", "Public record", History, path.startsWith("/explore/record")],
  ] as const;
  return (
    <nav aria-label="Explore" className="ex-nav">
      {links.map(([url, title, Icon, selected]) => (
        <Link key={url} href={url} prefetch={false} aria-current={selected ? "page" : undefined}>
          <Icon size={17} aria-hidden />
          {title}
        </Link>
      ))}
    </nav>
  );
}
