import { AppSidebarNav, type SidebarCounts, type SidebarProject } from "@/components/app-sidebar-nav";
import {
  GENERAL_SLUG,
  hasCurrentDecision,
  isHidden,
  listOpenNeedsYou,
  localToday,
} from "@/lib/server/needs-you";
import { ensureWeeklyUpdateReminder } from "@/lib/server/weekly-reminder";
import { getVault } from "@/lib/server/vault";
import rootPackage from "../../../package.json";

const QUIET_STATUSES = new Set(["archived", "launched", "cold"]);

/**
 * The sidebar with its counts. The counts come from the vault on each
 * render, so this half is a server component and the navigation itself
 * (which needs the current path) is a client one.
 *
 * Every read is allowed to fail: the sidebar still has to render on a
 * machine where the vault is not set up yet.
 */
export async function AppSidebar() {
  const counts: SidebarCounts = { today: 0, drafts: 0, followUps: 0 };
  let projects: SidebarProject[] = [];
  try {
    const vault = await getVault();
    if (vault.status().exists) {
      const today = localToday();
      await ensureWeeklyUpdateReminder();
      const [all, open, drafts, followUps] = await Promise.all([
        vault.listProjects().catch(() => []),
        listOpenNeedsYou().catch(() => []),
        vault.listDrafts().catch(() => []),
        vault.listFollowUps().catch(() => ({ active: [], resolved: [] })),
      ]);
      const active = all.filter((p) => p.status !== "archived");
      const activeSlugs = new Set(active.map((p) => p.slug));
      const shown = open.filter(
        (e) => (activeSlugs.has(e.slug) || e.slug === GENERAL_SLUG) && !isHidden(e, today),
      );
      const waiting = new Map<string, number>();
      for (const e of shown) waiting.set(e.slug, (waiting.get(e.slug) ?? 0) + 1);

      counts.today = shown.filter((e) => !hasCurrentDecision(e)).length;
      counts.drafts = drafts.filter((d) => d.state === "in-progress").length;
      counts.followUps = followUps.active.length;
      projects = active
        .map((p) => ({ slug: p.slug, name: p.name, waiting: waiting.get(p.slug) ?? 0 }))
        // A finished project with nothing waiting stays off the sidebar; it is on the projects page.
        .filter((p, i) => p.waiting > 0 || !QUIET_STATUSES.has(active[i]?.status ?? ""))
        .sort((a, b) => b.waiting - a.waiting || a.name.localeCompare(b.name));
    }
  } catch {
    // Fall through with empty counts.
  }
  return <AppSidebarNav counts={counts} projects={projects} version={rootPackage.version} />;
}
