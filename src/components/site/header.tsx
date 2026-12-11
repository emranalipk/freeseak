"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoSlot, Tagline, Wordmark } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { useToolStore } from "@/lib/tool-store";

/* v1.7.0 (M0 decisions 5-A and 6-A): the main navigation reads Tools,
   Guides, About, Contact — every label names a real page; "Why FreeSeak"
   and "FAQ" stay reachable as footer links (#why / #faq), which is where
   a visitor looks for them after reading the page. The header gains one
   primary action, "Browse all tools" → /tools; on phones the nav stays
   logo + Tools + theme, as before. */
const NAV = [
  { href: "/tools", label: "Tools" },
  { href: "/guides", label: "Guides" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/85 backdrop-blur-md">
      <div className="mx-auto flex h-[62px] w-full max-w-[1120px] items-center gap-3 px-4 sm:px-6">
        <Link
          href="/"
          /* v1.11.0: no aria-label override — the visible content
             ("freeseak Seek & Done") is the accessible name. A label that
             does not contain the visible text fails axe's
             label-content-name-mismatch (WCAG 2.5.3). */
          className="flex items-center gap-3"
        >
          <LogoSlot />
          <span className="flex flex-col gap-[3px]">
            <Wordmark />
            <Tagline />
          </span>
        </Link>

        <nav className="ml-auto flex items-center gap-1" aria-label="Main">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Search tools (Ctrl+K)"
            onClick={() => useToolStore.getState().setPalette(true)}
          >
            <Search className="size-[18px]" aria-hidden="true" />
          </Button>
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-lg px-3 py-2 text-[13.5px] font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                n.href === "/tools" ? "sm:hidden" : "hidden sm:inline-flex"
              }`}
            >
              {n.label}
            </Link>
          ))}
          <Button
            asChild
            className="ml-1 hidden sm:inline-flex"
            aria-label="Browse all tools"
          >
            <Link href="/tools">Browse all tools</Link>
          </Button>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
