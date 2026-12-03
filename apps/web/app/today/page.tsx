import { redirect } from "next/navigation";

// The Today dashboard was retired on 2026-12-02; Projects is the start page.
// This stub keeps old bookmarks working. The server actions next to it are
// still used by other components (see the cleanup list in SCRATCHPAD.md).
export default function TodayPage() {
  redirect("/projects");
}
