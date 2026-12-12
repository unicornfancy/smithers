"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

export interface SidebarProject {
  slug: string;
  name: string;
  /** Open entries waiting on Katie that are not hidden until a later day. */
  waiting: number;
}

export interface SidebarCounts {
  today: number;
  drafts: number;
  followUps: number;
}

const MORE = [
  { href: "/agendas", label: "Agendas" },
  { href: "/digest", label: "Personal Digest" },
  { href: "/afk", label: "AFK" },
  { href: "/style-guide", label: "Style Guide" },
];

function NavLink({
  href,
  label,
  count,
  active,
  muted = false,
}: {
  href: string;
  label: string;
  count?: number;
  active: boolean;
  muted?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      className={cn(
        "flex min-h-8 items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
        active
          ? "bg-sidebar-accent text-sidebar-primary"
          : "hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground",
        !active && (muted ? "text-muted-foreground" : "text-sidebar-foreground"),
      )}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count ? <span className="shrink-0 font-mono text-xs">{count}</span> : null}
    </Link>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="text-muted-foreground px-3 pb-1.5 text-xs font-medium">{children}</h2>;
}

export function AppSidebarNav({
  counts,
  projects,
  version,
}: {
  counts: SidebarCounts;
  projects: SidebarProject[];
  version: string;
}) {
  const pathname = usePathname();
  const at = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const waiting = projects.filter((p) => p.waiting > 0);
  const quiet = projects.filter((p) => p.waiting === 0);
  const inMore = MORE.some((item) => at(item.href));

  return (
    <aside className="bg-sidebar text-sidebar-foreground border-sidebar-border sticky top-0 flex h-screen w-62 shrink-0 flex-col gap-5 overflow-y-auto border-r px-3 py-5">
      <Link href="/today" className="flex items-center gap-2.5 px-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.png" alt="" className="size-8 rounded-md object-cover" />
        <span className="font-serif text-lg font-semibold leading-6">Smithers</span>
      </Link>

      <button
        type="button"
        onClick={() => {
          window.dispatchEvent(new CustomEvent("smithers:open-palette"));
        }}
        className="bg-muted text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground flex h-9 w-full shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors"
      >
        <Sparkles className="size-3.5" />
        <span className="flex-1 text-left">Ask or jump to</span>
        <kbd className="font-mono text-xs">⌘K</kbd>
      </button>

      <nav aria-label="Main" className="flex flex-col gap-0.5">
        <NavLink href="/today" label="Today" count={counts.today} active={at("/today")} />
        <NavLink href="/drafts" label="Drafts" count={counts.drafts} active={at("/drafts")} />
        <NavLink href="/follow-ups" label="Follow-ups" count={counts.followUps} active={at("/follow-ups")} />
        <NavLink href="/calls" label="Calls" active={at("/calls")} />
      </nav>

      {waiting.length > 0 ? (
        <nav aria-label="Projects waiting on you" className="flex flex-col gap-0.5">
          <GroupLabel>Projects waiting on you</GroupLabel>
          {waiting.map((p) => (
            <NavLink
              key={p.slug}
              href={`/projects/${p.slug}`}
              label={p.name}
              count={p.waiting}
              active={at(`/projects/${p.slug}`)}
            />
          ))}
        </nav>
      ) : null}

      <nav aria-label="Other projects" className="flex flex-col gap-0.5">
        {quiet.length > 0 ? <GroupLabel>Nothing waiting</GroupLabel> : null}
        {quiet.map((p) => (
          <NavLink
            key={p.slug}
            href={`/projects/${p.slug}`}
            label={p.name}
            active={at(`/projects/${p.slug}`)}
            muted
          />
        ))}
        <NavLink href="/projects" label="All projects" active={pathname === "/projects"} muted />
      </nav>

      <div className="border-sidebar-border mt-auto flex flex-col gap-0.5 border-t pt-3">
        <NavLink href="/weekly-updates" label="Weekly update" active={at("/weekly-updates")} />
        <details className="group" open={inMore ? true : undefined}>
          <summary className="hover:bg-sidebar-accent/50 focus-visible:ring-ring flex min-h-8 cursor-pointer list-none items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
            <span className="flex-1">More</span>
            <span className="text-muted-foreground text-xs font-medium group-open:hidden">Agendas, digest, AFK</span>
            <ChevronRight className="text-muted-foreground size-4 transition-transform group-open:rotate-90" />
          </summary>
          <div className="flex flex-col gap-0.5 pl-3">
            {MORE.map((item) => (
              <NavLink key={item.href} href={item.href} label={item.label} active={at(item.href)} />
            ))}
          </div>
        </details>
        <NavLink href="/settings" label="Settings" active={at("/settings") || at("/setup")} />
        <span className="text-muted-foreground px-3 pt-2 text-xs">v{version}</span>
      </div>
    </aside>
  );
}
