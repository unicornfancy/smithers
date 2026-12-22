import Link from "next/link";

import { Badge } from "@/components/ui/badge";

export interface SavedCallRow {
  recording_id: string;
  title: string;
  recorded_at: string;
  summary?: string;
  /** Analysed with the scoping note format. */
  scoping?: boolean;
  project?: { slug: string; name: string };
}

export interface LegacyCallRow {
  title: string;
  recorded_at: string;
  relative_path: string;
}

/**
 * Saved call notes from the vault, newest first. Each row opens the
 * notes page for that call.
 */
export function SavedCallsList({ rows }: { rows: SavedCallRow[] }) {
  return (
    <div className="overflow-hidden rounded-md border">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Call</th>
            <th className="px-3 py-2 text-left font-medium">Date</th>
            <th className="px-3 py-2 text-left font-medium">Project</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.recording_id}
              className="hover:bg-muted/30 border-t align-top"
            >
              <td className="px-3 py-2">
                <Link
                  href={`/calls/notes/${encodeURIComponent(row.recording_id)}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {row.title || "(untitled)"}
                </Link>
                {row.summary ? (
                  <p className="text-muted-foreground mt-0.5 line-clamp-2 text-xs">
                    {row.summary}
                  </p>
                ) : null}
              </td>
              <td className="text-muted-foreground whitespace-nowrap px-3 py-2 text-xs">
                {formatDate(row.recorded_at)}
              </td>
              <td className="px-3 py-2">
                <div className="flex flex-wrap gap-1">
                {row.scoping ? (
                  <Badge variant="outline" className="font-normal">
                    Scoping
                  </Badge>
                ) : null}
                {row.project ? (
                  <Link
                    href={`/projects/${row.project.slug}`}
                    className="hover:no-underline"
                  >
                    <Badge variant="secondary" className="font-normal">
                      {row.project.name}
                    </Badge>
                  </Link>
                ) : row.scoping ? null : (
                  <Badge variant="outline" className="font-normal">
                    Team call
                  </Badge>
                )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Notes files saved before Smithers processed calls. They have no
 * notes page, so this is a plain index of what is in the vault.
 */
export function LegacyCallsList({ rows }: { rows: LegacyCallRow[] }) {
  return (
    <details className="rounded-md border">
      <summary className="text-muted-foreground cursor-pointer px-3 py-2 text-sm">
        Older notes files ({rows.length})
      </summary>
      <p className="text-muted-foreground border-t px-3 py-2 text-xs">
        Saved to the vault before Smithers processed calls. Open them in
        Obsidian under <code>Call Notes/</code>.
      </p>
      <ul className="divide-y border-t text-sm">
        {rows.map((row) => (
          <li
            key={row.relative_path}
            className="flex items-baseline justify-between gap-4 px-3 py-1.5"
          >
            <span className="truncate">{row.title}</span>
            <span className="text-muted-foreground whitespace-nowrap text-xs">
              {formatDate(row.recorded_at)}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
