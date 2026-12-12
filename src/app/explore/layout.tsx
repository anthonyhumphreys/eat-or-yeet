import type { Metadata } from "next";
import Link from "next/link";
import { Navigation } from "./navigation";
import "./explore.css";

export const metadata: Metadata = {
  title: "Explore food recalls",
  description:
    "Follow published food notices across borders, trace documented product connections and compare changes over time.",
};
export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="page-shell explore">
      <Navigation />
      {children}
      <div className="ex-bottom">
        <Link href="/explore/coverage">Sources, coverage and corrections</Link>
        <Link href="/incidents">Browse current recalls</Link>
      </div>
    </div>
  );
}
