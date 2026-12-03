import { join, relative } from "node:path";

import type { ResolvedVaultOptions } from "./config";
import { fileMtime, listDir, tryReadFile, writeFileAtomic } from "./fs";
import {
  mergeFrontmatter,
  parseMarkdown,
  serializeMarkdown,
} from "./frontmatter";
import { newId } from "./ids";
import { vaultPaths } from "./paths";
import { extractFirstHeading, slugify, withoutMdExt } from "./slug";
import type {
  Project,
  ProjectContact,
  ProjectFrontmatter,
  ProjectKind,
  ProjectTeamMember,
  ProjectPriority,
  ProjectSource,
  ProjectStatus,
  ZendeskTicketRef,
} from "./types";

/**
 * List every project in the vault.
 *
 * Two physical layouts are supported, mirroring the existing personal-OS:
 *
 * 1. **Flat file** — `Projects/<Name>.md` (most of the existing vault)
 * 2. **Folder** — `Projects/<Name>/info.md` (or `Projects/<Name>/<Name>.md`,
 *    or first markdown file in the folder) — used for richer projects with
 *    `notes.md`, `agenda.md`, `deadlines.md` siblings.
 *
 * Either layout produces the same `Project` shape. Folder layout takes
 * precedence when both exist for the same name.
 */
export async function listProjects(
  opts: ResolvedVaultOptions,
): Promise<Project[]> {
  const paths = vaultPaths(opts);
  const entries = await listDir(paths.projects);

  const seen = new Set<string>();
  const out: Project[] = [];

  // Folder-layout projects first, so they win over a same-named flat file.
  for (const e of entries) {
    if (!e.isDirectory) continue;
    const folderPath = join(paths.projects, e.name);
    const project = await readFolderProject(opts, folderPath, e.name);
    if (project) {
      out.push(project);
      seen.add(project.slug);
    }
  }

  for (const e of entries) {
    if (!e.isFile || !e.name.toLowerCase().endsWith(".md")) continue;
    const filePath = join(paths.projects, e.name);
    const project = await readFlatProject(opts, filePath, e.name);
    if (project && !seen.has(project.slug)) {
      out.push(project);
      seen.add(project.slug);
    }
  }

  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

/**
 * Read a single project by slug. Returns `null` if no matching folder or file.
 */
export async function readProject(
  opts: ResolvedVaultOptions,
  slug: string,
): Promise<Project | null> {
  const paths = vaultPaths(opts);
  const entries = await listDir(paths.projects);
  for (const e of entries) {
    if (e.isDirectory && slugify(e.name) === slug) {
      const folderPath = join(paths.projects, e.name);
      return readFolderProject(opts, folderPath, e.name);
    }
  }
  for (const e of entries) {
    if (
      e.isFile &&
      e.name.toLowerCase().endsWith(".md") &&
      slugify(withoutMdExt(e.name)) === slug
    ) {
      return readFlatProject(opts, join(paths.projects, e.name), e.name);
    }
  }
  // Fallback: filename may have drifted from the frontmatter `slug:` (e.g. user
  // renamed the file in Obsidian without updating the frontmatter, or vice
  // versa). Scan and resolve by frontmatter slug so links don't break.
  const all = await listProjects(opts);
  return all.find((p) => p.slug === slug) ?? null;
}

/**
 * Ensure a project file has a stable `project_id` in its frontmatter.
 * Adds one only if missing; safe to call repeatedly. Returns the (possibly
 * generated) id.
 */
export async function ensureProjectId(
  opts: ResolvedVaultOptions,
  project: Project,
): Promise<string> {
  if (project.source.kind === "hive-mind") {
    // Hive Mind writes go through a separate flow; we don't mutate that file here.
    return project.project_id;
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (!raw) return project.project_id;
  const { data, content } = parseMarkdown(raw);
  if (data.project_id) return String(data.project_id);
  const id = project.project_id || newId();
  const merged = mergeFrontmatter(data, {
    project_id: id,
    slug: project.slug,
    name: project.name,
    kind: project.kind,
    status: project.status,
  });
  await writeFileAtomic(path, serializeMarkdown(merged, content));
  return id;
}

// --- internals ---

async function readFolderProject(
  opts: ResolvedVaultOptions,
  folderPath: string,
  folderName: string,
): Promise<Project | null> {
  const candidates = [
    "info.md",
    "INFO.md",
    `${folderName}.md`,
  ];
  const entries = await listDir(folderPath);
  const fileEntry =
    entries.find((e) => e.isFile && candidates.includes(e.name)) ??
    entries.find(
      (e) => e.isFile && e.name.toLowerCase().endsWith(".md"),
    );
  if (!fileEntry) return null;

  const filePath = join(folderPath, fileEntry.name);
  return projectFromFile(opts, {
    filePath,
    folderName,
    fallbackName: folderName,
    source: {
      kind: "vault-folder",
      absolute_path: filePath,
      relative_path: relative(opts.vaultPath, filePath),
      folder_path: folderPath,
    },
  });
}

async function readFlatProject(
  opts: ResolvedVaultOptions,
  filePath: string,
  fileName: string,
): Promise<Project | null> {
  return projectFromFile(opts, {
    filePath,
    folderName: undefined,
    fallbackName: withoutMdExt(fileName),
    source: {
      kind: "vault-flat",
      absolute_path: filePath,
      relative_path: relative(opts.vaultPath, filePath),
    },
  });
}

async function projectFromFile(
  opts: ResolvedVaultOptions,
  args: {
    filePath: string;
    folderName: string | undefined;
    fallbackName: string;
    source: ProjectSource;
  },
): Promise<Project | null> {
  const raw = await tryReadFile(args.filePath);
  if (raw === null) return null;

  const { data, content } = parseMarkdown(raw);
  const fm = data as ProjectFrontmatter;
  const heading = extractFirstHeading(content);

  const name = fm.name ?? heading ?? args.fallbackName;
  const slug = fm.slug ?? slugify(args.folderName ?? args.fallbackName);
  const kind: ProjectKind = fm.kind ?? "personal";
  const status: ProjectStatus = fm.status ?? "active";

  const mtime =
    (await fileMtime(args.filePath)) ?? new Date(0).toISOString();

  return {
    project_id: fm.project_id ?? deriveStableLocalId(args.source),
    slug,
    name,
    kind,
    status,
    priority: coerceProjectPriority(fm.priority),
    source: args.source,
    partner: fm.partner,
    github_repo: fm.github_repo,
    staging_url: fm.staging_url,
    production_url: fm.production_url,
    figma_url: fm.figma_url,
    designs_url: fm.designs_url,
    kickoff_url: fm.kickoff_url,
    google_drive_url: fm.google_drive_url,
    linear_project_id: fm.linear_project_id,
    linear_project_slug: fm.linear_project_slug,
    zendesk_tickets: normalizeZendeskTickets(fm.zendesk_tickets),
    zendesk_search_terms: normalizeStringArray(fm.zendesk_search_terms),
    fathom_search_terms: normalizeStringArray(fm.fathom_search_terms),
    fathom_excluded_recording_ids: normalizeStringArray(
      fm.fathom_excluded_recording_ids,
    ),
    contacts: normalizeContacts(fm.contacts),
    team: normalizeTeam(fm.team),
    reply_thread: fm.reply_thread == null ? undefined : String(fm.reply_thread).trim() || undefined,
    staging_notes: typeof fm.staging_notes === "string" ? fm.staging_notes.trim() || undefined : undefined,
    p2_url: fm.p2_url,
    slack_channel: fm.slack_channel,
    agenda_file: fm.agenda_file,
    next_nudge: fm.next_nudge,
    review_interval_days: fm.review_interval_days,
    nda: fm.nda,
    tags: Array.isArray(fm.tags) ? fm.tags : [],
    hive_mind_partner_slug: fm.hive_mind_partner_slug,
    hive_mind_project_slug: fm.hive_mind_project_slug,
    tam_role:
      fm.tam_role === "secondary" || fm.tam_role === "primary"
        ? fm.tam_role
        : undefined,
    primary_tam: fm.primary_tam,
    covering_for: fm.covering_for,
    covering_until: fm.covering_until,
    heading,
    modified_at: mtime,
  };
}

/**
 * Derive a temporary id from a file path so the UI can key off it before
 * the user opts into having a real `project_id` written into frontmatter.
 *
 * Marked with a `local:` prefix so we know it's not a real UUID and can
 * upgrade it via `ensureProjectId` on first edit.
 */
function deriveStableLocalId(source: ProjectSource): string {
  return `local:${source.relative_path}`;
}

/**
 * Coerce a frontmatter zendesk_tickets value into a normalized
 * ZendeskTicketRef[]. Accepts a mix of:
 *   - bare strings ("11134851") → object with just the id
 *   - URL strings ("https://.../tickets/11134851") → object with extracted id
 *   - objects { id, subject?, status?, ... } → object kept as-is
 *   - numbers (legacy) → object with stringified id
 *
 * Entries that can't yield a numeric id are dropped silently. Returns
 * undefined when nothing usable is present so downstream consumers
 * can skip the field cleanly.
 */
function normalizeZendeskTickets(raw: unknown): ZendeskTicketRef[] | undefined {
  if (raw == null) return undefined;
  const items = Array.isArray(raw) ? raw : [raw];
  const out: ZendeskTicketRef[] = [];
  for (const item of items) {
    const ref = coerceTicketRef(item);
    if (ref) out.push(ref);
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Coerce a frontmatter value into a clean string[]. Tolerates a single
 * string scalar, comma-separated string, or array. Returns undefined
 * when nothing usable is present.
 */
const cleanStr = (v: unknown): string | undefined => {
  if (v == null) return undefined;
  const s = String(v).trim();
  return s || undefined;
};

/** Registry contacts: entries without an email are dropped, emails are lowercased and deduped. */
export function normalizeContacts(raw: unknown): ProjectContact[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: ProjectContact[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const email = cleanStr(o.email)?.toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    const c: ProjectContact = { email };
    const name = cleanStr(o.name);
    const role = cleanStr(o.role);
    const source = cleanStr(o.source);
    if (name) c.name = name;
    if (role) c.role = role;
    if (source) c.source = source;
    out.push(c);
  }
  return out.length > 0 ? out : undefined;
}

/** Registry team: entries without a name are dropped. */
export function normalizeTeam(raw: unknown): ProjectTeamMember[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ProjectTeamMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const name = cleanStr(o.name);
    if (!name) continue;
    const m: ProjectTeamMember = { name };
    const role = cleanStr(o.role);
    const handle = cleanStr(o.handle)?.replace(/^@/, "");
    if (role) m.role = role;
    if (handle) m.handle = handle;
    out.push(m);
  }
  return out.length > 0 ? out : undefined;
}

function normalizeStringArray(raw: unknown): string[] | undefined {
  if (raw == null) return undefined;
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[\n,]+/)
      : [];
  const cleaned = items
    .map((s) => (s == null ? "" : String(s).trim()))
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Accept only the three valid priority strings; anything else falls
 * through to undefined so a stray value in frontmatter doesn't poison
 * the typed shape.
 */
function coerceProjectPriority(raw: unknown): ProjectPriority | undefined {
  if (raw == null) return undefined;
  if (raw === "high" || raw === "medium" || raw === "low") return raw;
  return undefined;
}

function coerceTicketRef(item: unknown): ZendeskTicketRef | null {
  if (item == null) return null;
  if (typeof item === "number") {
    const id = String(item);
    return /^\d+$/.test(id) ? { id } : null;
  }
  if (typeof item === "string") {
    const id = extractTicketIdLocal(item);
    return id ? { id } : null;
  }
  if (typeof item === "object") {
    const obj = item as Record<string, unknown>;
    const rawId = obj["id"] ?? obj["ticket_id"];
    const id =
      typeof rawId === "string"
        ? extractTicketIdLocal(rawId)
        : typeof rawId === "number"
          ? String(rawId)
          : null;
    if (!id || !/^\d+$/.test(id)) return null;
    const ref: ZendeskTicketRef = { id };
    if (typeof obj["subject"] === "string") ref.subject = obj["subject"];
    if (typeof obj["status"] === "string") ref.status = obj["status"];
    if (typeof obj["priority"] === "string") ref.priority = obj["priority"];
    if (typeof obj["updated_at"] === "string") ref.updated_at = obj["updated_at"];
    return ref;
  }
  return null;
}

export interface CreateProjectInput {
  /** Display name. Used for the H1 + filename. */
  name: string;
  /**
   * Optional explicit slug. When omitted, derived from `name` via the
   * existing slugify helper. Slugs determine both the filename and the
   * URL of the project workbench, so the user typically wants control.
   */
  slug?: string;
  kind: ProjectKind;
  status?: ProjectStatus;
  /** Optional initial body. Defaults to a single H1 derived from name. */
  body?: string;
  /** Frontmatter overrides; merged on top of derived defaults. */
  frontmatter?: Partial<ProjectFrontmatter>;
}

export interface CreateProjectResult {
  slug: string;
  absolute_path: string;
  relative_path: string;
}

/**
 * Create a new project markdown file in `Projects/`. Defaults to the
 * flat-file layout (`Projects/<Display Name>.md`); the folder layout
 * is for projects that grow siblings later. Refuses to overwrite an
 * existing file by either name or slug — caller picks a different
 * slug or edits the existing project.
 *
 * Atomic write: a partial crash mid-write doesn't corrupt the vault.
 */
export async function createProject(
  opts: ResolvedVaultOptions,
  input: CreateProjectInput,
): Promise<CreateProjectResult> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Project name is required");
  }
  const slug = (input.slug?.trim() || slugify(trimmedName)).trim();
  if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    throw new Error(
      `Slug "${slug}" must be lowercase alphanumeric + hyphens, starting with a letter or digit`,
    );
  }

  const paths = vaultPaths(opts);
  // Filename uses the display name (Obsidian-friendly); the slug field
  // in frontmatter is what Smithers keys off internally. Strip
  // filesystem-unsafe characters from the display name to avoid path
  // surprises.
  const fileName = `${sanitizeFileName(trimmedName)}.md`;
  const absolutePath = join(paths.projects, fileName);

  // Refuse to overwrite an existing project file (either by display
  // name or by slug — slug collisions cause routing surprises).
  const existingByName = await tryReadFile(absolutePath);
  if (existingByName !== null) {
    throw new Error(
      `A project file already exists at ${relative(opts.vaultPath, absolutePath)}. Pick a different name or edit the existing file.`,
    );
  }
  const existingProjects = await listProjects(opts).catch(() => []);
  if (existingProjects.some((p) => p.slug === slug)) {
    throw new Error(
      `Slug "${slug}" is already used by another project. Pick a different slug.`,
    );
  }

  // Caller frontmatter applies first; identity + locked fields win at
  // the end so a stray override can't break slug/name/kind.
  const frontmatter: ProjectFrontmatter = {
    ...(input.frontmatter ?? {}),
    project_id: newId(),
    slug,
    name: trimmedName,
    kind: input.kind,
    status: input.status ?? input.frontmatter?.status ?? "active",
  };

  const body = input.body ?? `\n\n# ${trimmedName}\n`;
  const content = serializeMarkdown(
    frontmatter as unknown as Record<string, unknown>,
    body,
  );
  await writeFileAtomic(absolutePath, content);

  return {
    slug,
    absolute_path: absolutePath,
    relative_path: relative(opts.vaultPath, absolutePath),
  };
}

export interface CreateProjectScratchpadInput {
  name: string;
  slug: string;
  /** Defaults to "partner" when `partner` is set, "personal" otherwise. */
  kind?: ProjectKind;
  partner?: string;
  hive_mind_partner_slug?: string;
  hive_mind_project_slug?: string;
  linear_project_id?: string;
}

export interface CreateProjectScratchpadResult {
  absolute_path: string;
  relative_path: string;
  /** False when a file already existed at the target path and was preserved. */
  created: boolean;
}

/**
 * Seed a new `Projects/<Name>.md` file with minimal frontmatter and an empty
 * "## Open Items" checkbox so the user has something to type into immediately.
 * Idempotent: if a file already exists at the target path, it is preserved
 * untouched and `created: false` is returned. Used by the onboarding flow
 * when importing from Hive Mind / Linear.
 */
export async function createProjectScratchpad(
  opts: ResolvedVaultOptions,
  input: CreateProjectScratchpadInput,
): Promise<CreateProjectScratchpadResult> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Project name is required");
  }
  const trimmedSlug = input.slug.trim();
  if (!trimmedSlug) {
    throw new Error("Project slug is required");
  }

  const paths = vaultPaths(opts);
  const fileName = `${sanitizeFileName(trimmedName)}.md`;
  const absolutePath = join(paths.projects, fileName);
  const relativePath = relative(opts.vaultPath, absolutePath);

  const existing = await tryReadFile(absolutePath);
  if (existing !== null) {
    return { absolute_path: absolutePath, relative_path: relativePath, created: false };
  }

  const partner = nonEmpty(input.partner);
  const kind: ProjectKind = input.kind ?? (partner ? "partner" : "personal");

  // serializeMarkdown strips undefined entries, so unset optional fields
  // never reach the YAML — that gives us "omit when empty" for free.
  const frontmatter: Record<string, unknown> = {
    name: trimmedName,
    slug: trimmedSlug,
    kind,
    partner,
    hive_mind_partner_slug: nonEmpty(input.hive_mind_partner_slug),
    hive_mind_project_slug: nonEmpty(input.hive_mind_project_slug),
    linear_project_id: nonEmpty(input.linear_project_id),
    created_at: new Date().toISOString(),
  };

  const body = `\n# ${trimmedName}\n\n## Open Items\n\n- [ ] \n`;
  await writeFileAtomic(absolutePath, serializeMarkdown(frontmatter, body));

  return { absolute_path: absolutePath, relative_path: relativePath, created: true };
}

function nonEmpty(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

// -------- clone project for new phase --------

/**
 * Fields the clone helper is allowed to carry from source → new project.
 * Everything not in this set (project_id, zendesk_tickets, fathom_*,
 * agenda_file, next_nudge, hive_mind_project_slug, status, created_at,
 * follow-ups, and all body content) is intentionally NEVER cloned —
 * those are instance-specific to the source phase.
 */
export interface CloneProjectFrontmatter {
  partner?: string;
  hive_mind_partner_slug?: string;
  kind?: ProjectKind;
  nda?: boolean;
  tags?: string[];
  github_repo?: string;
  staging_url?: string;
  production_url?: string;
  figma_url?: string;
  designs_url?: string;
  kickoff_url?: string;
  google_drive_url?: string;
  p2_url?: string;
  slack_channel?: string;
  zendesk_search_terms?: string[];
  linear_project_id?: string;
  linear_project_slug?: string;
}

export interface CloneProjectInput {
  new_name: string;
  new_slug: string;
  frontmatter: CloneProjectFrontmatter;
}

export interface CloneProjectResult {
  absolute_path: string;
  relative_path: string;
  slug: string;
  /** False when a file already existed at the target path (name collision). */
  created: boolean;
}

/**
 * Create a sibling project seeded with a caller-selected subset of
 * frontmatter from an existing source project. Used by the "Clone as
 * new project" workbench action when starting a new phase of the
 * same partner engagement.
 *
 * The caller (server action + modal) is responsible for tier
 * classification — picking which fields to carry from source. This
 * helper just writes what it's given. Fields explicitly excluded
 * from `CloneProjectFrontmatter` (project_id, zendesk_tickets,
 * fathom search terms, agenda_file, follow-ups, body content) can
 * never be cloned regardless of caller intent — those are
 * instance-specific and must be fresh.
 *
 * Idempotent: if a file already exists at the target path, it is
 * preserved and `created: false` is returned. Never overwrites.
 */
export async function cloneProjectForNewPhase(
  opts: ResolvedVaultOptions,
  input: CloneProjectInput,
): Promise<CloneProjectResult> {
  const trimmedName = input.new_name.trim();
  if (!trimmedName) {
    throw new Error("Project name is required");
  }
  const trimmedSlug = input.new_slug.trim();
  if (!trimmedSlug) {
    throw new Error("Project slug is required");
  }

  const paths = vaultPaths(opts);
  const fileName = `${sanitizeFileName(trimmedName)}.md`;
  const absolutePath = join(paths.projects, fileName);
  const relativePath = relative(opts.vaultPath, absolutePath);

  const existing = await tryReadFile(absolutePath);
  if (existing !== null) {
    return {
      absolute_path: absolutePath,
      relative_path: relativePath,
      slug: trimmedSlug,
      created: false,
    };
  }

  const fm = input.frontmatter;
  const partner = nonEmpty(fm.partner);
  const kind: ProjectKind = fm.kind ?? (partner ? "partner" : "personal");

  // serializeMarkdown strips undefined entries; that gives us "omit
  // when empty" without a per-field guard.
  const frontmatter: Record<string, unknown> = {
    name: trimmedName,
    slug: trimmedSlug,
    kind,
    status: "active",
    partner,
    hive_mind_partner_slug: nonEmpty(fm.hive_mind_partner_slug),
    nda: fm.nda === true ? true : undefined,
    tags: fm.tags && fm.tags.length > 0 ? fm.tags : undefined,
    github_repo: nonEmpty(fm.github_repo),
    staging_url: nonEmpty(fm.staging_url),
    production_url: nonEmpty(fm.production_url),
    figma_url: nonEmpty(fm.figma_url),
    designs_url: nonEmpty(fm.designs_url),
    kickoff_url: nonEmpty(fm.kickoff_url),
    google_drive_url: nonEmpty(fm.google_drive_url),
    p2_url: nonEmpty(fm.p2_url),
    slack_channel: nonEmpty(fm.slack_channel),
    zendesk_search_terms:
      fm.zendesk_search_terms && fm.zendesk_search_terms.length > 0
        ? fm.zendesk_search_terms
        : undefined,
    linear_project_id: nonEmpty(fm.linear_project_id),
    linear_project_slug: nonEmpty(fm.linear_project_slug),
    created_at: new Date().toISOString(),
  };

  const body = `\n# ${trimmedName}\n\n## Open Items\n\n- [ ] \n`;
  await writeFileAtomic(absolutePath, serializeMarkdown(frontmatter, body));

  return {
    absolute_path: absolutePath,
    relative_path: relativePath,
    slug: trimmedSlug,
    created: true,
  };
}

export interface AddProjectZendeskTicketResult {
  zendesk_tickets: ZendeskTicketRef[];
  /** True when the ticket was newly added; false when it was a no-op duplicate. */
  added: boolean;
}

/**
 * Append a Zendesk ticket reference to the project's `zendesk_tickets`
 * frontmatter array. Accepts either a bare ref (id or URL) or a rich
 * object — when the rich form is supplied, subject/status/updated_at
 * are persisted to frontmatter so the panel can render them without
 * an upstream lookup.
 *
 * Idempotent: if a ticket with the same numeric id is already present
 * (regardless of whether the existing entry is a raw id or a full URL),
 * the call is a no-op and `added` is false.
 *
 * Appends to the end so the existing primary stays primary.
 */
export async function addProjectZendeskTicket(
  opts: ResolvedVaultOptions,
  slug: string,
  ticketRefOrSummary: string | ZendeskTicketRef,
): Promise<AddProjectZendeskTicketResult> {
  const incoming =
    typeof ticketRefOrSummary === "string"
      ? coerceTicketRef(ticketRefOrSummary.trim())
      : coerceTicketRef(ticketRefOrSummary);
  if (!incoming) {
    throw new Error("Ticket reference is required");
  }
  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; ticket edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);

  const existing = normalizeZendeskTickets(data["zendesk_tickets"]) ?? [];
  if (existing.some((ref) => ref.id === incoming.id)) {
    return { zendesk_tickets: existing, added: false };
  }
  const next: ZendeskTicketRef[] = [...existing, incoming];
  const merged = { ...data, zendesk_tickets: serializeTicketRefs(next) };
  await writeFileAtomic(path, serializeMarkdown(merged, content));
  return { zendesk_tickets: next, added: true };
}

/**
 * Convert ZendeskTicketRef[] back to the on-disk YAML form. Entries
 * without persisted metadata stay as bare strings (so the file stays
 * readable for projects that haven't been touched since the schema
 * change); entries with metadata become objects.
 */
function serializeTicketRefs(refs: ZendeskTicketRef[]): unknown[] {
  return refs.map((ref) => {
    const hasMeta =
      ref.subject !== undefined ||
      ref.status !== undefined ||
      ref.priority !== undefined ||
      ref.updated_at !== undefined;
    if (!hasMeta) return ref.id;
    const out: Record<string, unknown> = { id: ref.id };
    if (ref.subject !== undefined) out["subject"] = ref.subject;
    if (ref.status !== undefined) out["status"] = ref.status;
    if (ref.priority !== undefined) out["priority"] = ref.priority;
    if (ref.updated_at !== undefined) out["updated_at"] = ref.updated_at;
    return out;
  });
}

export interface SetPrimaryZendeskTicketResult {
  zendesk_tickets: ZendeskTicketRef[];
  /** True when the array order changed; false when the target was already primary. */
  changed: boolean;
}

/**
 * Promote a Zendesk ticket to "primary" by moving its entry to position
 * 0 in the project's `zendesk_tickets` array. Matches by canonical
 * numeric id. No-op if the ticket is already at position 0.
 */
export async function setPrimaryZendeskTicket(
  opts: ResolvedVaultOptions,
  slug: string,
  ticketId: string,
): Promise<SetPrimaryZendeskTicketResult> {
  const targetId = extractTicketIdLocal(ticketId) ?? ticketId.trim();
  if (!targetId) {
    throw new Error("Ticket id is required");
  }
  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; ticket edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);
  const existing = normalizeZendeskTickets(data["zendesk_tickets"]) ?? [];
  const idx = existing.findIndex((ref) => ref.id === targetId);
  if (idx < 0) {
    throw new Error(
      `Ticket ${targetId} is not attached to project "${slug}"`,
    );
  }
  if (idx === 0) {
    return { zendesk_tickets: existing, changed: false };
  }
  const next = [...existing];
  const [picked] = next.splice(idx, 1);
  next.unshift(picked!);
  const merged = { ...data, zendesk_tickets: serializeTicketRefs(next) };
  await writeFileAtomic(path, serializeMarkdown(merged, content));
  return { zendesk_tickets: next, changed: true };
}

export interface AppendDecisionsInput {
  /** Display title of the call (used in the section header). */
  call_title: string;
  /** YYYY-MM-DD or full ISO; truncated to date for the section header. */
  call_date: string;
  /** Plain-text decision lines, with optional context. */
  decisions: Array<{ text: string; context?: string }>;
  /** Optional URL the section header links to (Fathom share link). */
  call_url?: string;
}

export interface AppendDecisionsResult {
  /** Whether the file was rewritten. False when decisions list was empty. */
  changed: boolean;
}

/**
 * Append a "## Decisions" section to the project's body, with a per-call
 * sub-block listing the decisions. Creates the heading if missing;
 * otherwise tucks the new sub-block at the end of the existing section
 * so older decisions stay visible above newer ones.
 *
 * Each decision becomes a `- ` bullet. Optional `context` lines render
 * as nested italic text under the bullet so they're skimmable but
 * separate from the decision itself.
 */
export async function appendDecisionsToProject(
  opts: ResolvedVaultOptions,
  slug: string,
  input: AppendDecisionsInput,
): Promise<AppendDecisionsResult> {
  const decisions = input.decisions
    .map((d) => ({ text: d.text.trim(), context: d.context?.trim() }))
    .filter((d) => d.text.length > 0);
  if (decisions.length === 0) {
    return { changed: false };
  }
  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; decision edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);

  const date = (input.call_date ?? "").slice(0, 10);
  const title = input.call_title.trim() || "untitled call";
  const headerText = input.call_url
    ? `### From call ${date} — [${title}](${input.call_url})`
    : `### From call ${date} — ${title}`;

  const block: string[] = [headerText];
  for (const d of decisions) {
    block.push(`- ${d.text}`);
    if (d.context) {
      block.push(`  *${d.context}*`);
    }
  }
  block.push("");
  const blockText = block.join("\n");

  const lines = content.split(/\r?\n/);
  const sectionStart = lines.findIndex(
    (line) => /^##\s+Decisions\s*$/.test(line.trim()),
  );

  let nextContent: string;
  if (sectionStart < 0) {
    // No section yet — append as a new top-level section.
    const trimmed = content.replace(/\s+$/, "");
    nextContent =
      (trimmed ? `${trimmed}\n\n` : "") + `## Decisions\n\n${blockText}\n`;
  } else {
    // Find the end of the Decisions section (next `## ` or end of body).
    let sectionEnd = lines.length;
    for (let i = sectionStart + 1; i < lines.length; i++) {
      if (/^##\s+\S/.test(lines[i]!)) {
        sectionEnd = i;
        break;
      }
    }
    // Walk back through trailing blank lines so the new block tucks
    // immediately after the last content of the existing section.
    let insertAt = sectionEnd;
    while (insertAt > sectionStart + 1 && lines[insertAt - 1]!.trim() === "") {
      insertAt -= 1;
    }
    const before = lines.slice(0, insertAt);
    const after = lines.slice(insertAt);
    // Ensure exactly one blank line between existing content and new block.
    const needsLeadingBlank =
      before.length > 0 && before[before.length - 1]!.trim() !== "";
    nextContent = [
      ...before,
      ...(needsLeadingBlank ? [""] : []),
      blockText,
      ...after,
    ].join("\n");
  }

  await writeFileAtomic(path, serializeMarkdown(data, nextContent));
  return { changed: true };
}

export interface UpdateProjectFrontmatterPatch {
  name?: string;
  slug?: string;
  kind?: ProjectKind;
  status?: ProjectStatus;
  /**
   * User-tagged priority; "" clears the field. Coerced at parse time —
   * unknown strings are dropped silently rather than written.
   */
  priority?: ProjectPriority | "";
  partner?: string;
  github_repo?: string;
  staging_url?: string;
  production_url?: string;
  figma_url?: string;
  designs_url?: string;
  kickoff_url?: string;
  google_drive_url?: string;
  linear_project_id?: string;
  linear_project_slug?: string;
  hive_mind_partner_slug?: string;
  hive_mind_project_slug?: string;
  p2_url?: string;
  slack_channel?: string;
  agenda_file?: string;
  next_nudge?: string;
  review_interval_days?: number;
  nda?: boolean;
  tags?: string[];
  /** "primary" | "secondary" | "" to clear. */
  tam_role?: "primary" | "secondary" | "";
  primary_tam?: string;
  covering_for?: string;
  /** YYYY-MM-DD when coverage window expires; "" clears. */
  covering_until?: string;
  /** Registry fields. Arrays replace the stored list; [] clears. */
  contacts?: ProjectContact[];
  team?: ProjectTeamMember[];
  reply_thread?: string;
  staging_notes?: string;
  /** Bare ids or rich refs; replaces the stored list. */
  zendesk_tickets?: Array<string | ZendeskTicketRef>;
}

export interface UpdateProjectFrontmatterResult {
  /** Final frontmatter after the patch landed. */
  frontmatter: Record<string, unknown>;
  /** Whether the on-disk content actually changed. */
  changed: boolean;
}

/**
 * Apply a partial frontmatter update to a project file. Patch semantics:
 *   - omitted (undefined) keys are left as-is on disk
 *   - empty-string strings clear the field (key removed from frontmatter)
 *   - empty arrays clear the field
 *   - typed values set the field
 *
 * Identity fields (project_id, slug) are intentionally not patchable here
 * — slug changes drive filename + URL changes that need a more careful
 * rename flow, and project_id is generated once and never edited.
 */
export async function updateProjectFrontmatter(
  opts: ResolvedVaultOptions,
  slug: string,
  patch: UpdateProjectFrontmatterPatch,
): Promise<UpdateProjectFrontmatterResult> {
  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; metadata edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);
  const next: Record<string, unknown> = { ...data };
  let touched = false;

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") {
        if (key in next) {
          delete next[key];
          touched = true;
        }
      } else if (next[key] !== trimmed) {
        next[key] = trimmed;
        touched = true;
      }
    } else if (typeof value === "boolean") {
      if (value === false) {
        if (key in next) {
          delete next[key];
          touched = true;
        }
      } else if (next[key] !== value) {
        next[key] = value;
        touched = true;
      }
    } else if (typeof value === "number") {
      if (next[key] !== value) {
        next[key] = value;
        touched = true;
      }
    } else if (Array.isArray(value)) {
      if (value.length === 0) {
        if (key in next) {
          delete next[key];
          touched = true;
        }
      } else if (
        !Array.isArray(next[key]) ||
        JSON.stringify(next[key]) !== JSON.stringify(value)
      ) {
        next[key] = value;
        touched = true;
      }
    }
  }

  if (!touched) {
    return { frontmatter: data, changed: false };
  }
  await writeFileAtomic(path, serializeMarkdown(next, content));
  return { frontmatter: next, changed: true };
}

export interface SetProjectZendeskSearchTermsResult {
  zendesk_search_terms: string[];
  /** True when the on-disk value changed; false when the input matched what was there. */
  changed: boolean;
}

/**
 * Overwrite the project's `zendesk_search_terms` frontmatter field with
 * the supplied list. Empty input clears the field entirely (omitted
 * from frontmatter rather than written as `[]`) so the file stays clean.
 */
export async function setProjectZendeskSearchTerms(
  opts: ResolvedVaultOptions,
  slug: string,
  terms: string[],
): Promise<SetProjectZendeskSearchTermsResult> {
  const cleaned = terms
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t, i, arr) => arr.indexOf(t) === i);

  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; settings edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);
  const existing = normalizeStringArray(data["zendesk_search_terms"]) ?? [];
  if (
    existing.length === cleaned.length &&
    existing.every((t, i) => t === cleaned[i])
  ) {
    return { zendesk_search_terms: existing, changed: false };
  }
  const merged = { ...data };
  if (cleaned.length === 0) {
    delete merged["zendesk_search_terms"];
  } else {
    merged["zendesk_search_terms"] = cleaned;
  }
  await writeFileAtomic(path, serializeMarkdown(merged, content));
  return { zendesk_search_terms: cleaned, changed: true };
}

export interface SetProjectFathomSearchTermsResult {
  fathom_search_terms: string[];
  changed: boolean;
}

/** Mirror of setProjectZendeskSearchTerms for fathom_search_terms. */
export async function setProjectFathomSearchTerms(
  opts: ResolvedVaultOptions,
  slug: string,
  terms: string[],
): Promise<SetProjectFathomSearchTermsResult> {
  const cleaned = terms
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t, i, arr) => arr.indexOf(t) === i);

  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; settings edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);
  const existing = normalizeStringArray(data["fathom_search_terms"]) ?? [];
  if (
    existing.length === cleaned.length &&
    existing.every((t, i) => t === cleaned[i])
  ) {
    return { fathom_search_terms: existing, changed: false };
  }
  const merged = { ...data };
  if (cleaned.length === 0) {
    delete merged["fathom_search_terms"];
  } else {
    merged["fathom_search_terms"] = cleaned;
  }
  await writeFileAtomic(path, serializeMarkdown(merged, content));
  return { fathom_search_terms: cleaned, changed: true };
}

export interface AddFathomExcludedRecordingIdResult {
  fathom_excluded_recording_ids: string[];
  changed: boolean;
}

/**
 * Append a recording id to a project's `fathom_excluded_recording_ids`,
 * de-duplicated. Idempotent: re-marking the same recording is a no-op.
 * Used by the workbench Detach button when a fuzzy-match false-positive
 * surfaces a call on the wrong project.
 */
export async function addFathomExcludedRecordingId(
  opts: ResolvedVaultOptions,
  slug: string,
  recordingId: string,
): Promise<AddFathomExcludedRecordingIdResult> {
  const trimmed = recordingId.trim();
  if (!trimmed) {
    throw new Error("recordingId is required");
  }
  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; settings edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);
  const existing =
    normalizeStringArray(data["fathom_excluded_recording_ids"]) ?? [];
  if (existing.includes(trimmed)) {
    return { fathom_excluded_recording_ids: existing, changed: false };
  }
  const updated = [...existing, trimmed];
  const merged = { ...data, fathom_excluded_recording_ids: updated };
  await writeFileAtomic(path, serializeMarkdown(merged, content));
  return { fathom_excluded_recording_ids: updated, changed: true };
}

export interface RefreshZendeskMetadataResult {
  zendesk_tickets: ZendeskTicketRef[];
  /** Number of tickets whose metadata was newly persisted this call. */
  updated: number;
}

/**
 * Merge fresh ticket metadata (subject + status + updated_at + priority)
 * into the project's `zendesk_tickets` frontmatter. Existing rich entries
 * are *replaced* with the new metadata when supplied; bare-id entries
 * graduate to rich entries. Tickets not in `summaries` are left alone.
 *
 * Used as a one-shot backfill when the user clicks "Refresh metadata"
 * on the Threads panel — the upstream search runs once and we persist
 * what it returned so subsequent renders read directly from frontmatter.
 */
export async function refreshProjectZendeskMetadata(
  opts: ResolvedVaultOptions,
  slug: string,
  summaries: ZendeskTicketRef[],
): Promise<RefreshZendeskMetadataResult> {
  const project = await readProject(opts, slug);
  if (!project) {
    throw new Error(`Project "${slug}" not found`);
  }
  if (project.source.kind === "hive-mind") {
    throw new Error(
      `Project "${slug}" lives in Hive Mind; ticket edits go through the shared-notes flow`,
    );
  }
  const path = project.source.absolute_path;
  const raw = await tryReadFile(path);
  if (raw === null) {
    throw new Error(`Project file disappeared at ${path}`);
  }
  const { data, content } = parseMarkdown(raw);
  const existing = normalizeZendeskTickets(data["zendesk_tickets"]) ?? [];

  const summaryById = new Map(summaries.map((s) => [s.id, s]));
  let updated = 0;
  const next = existing.map((ref) => {
    const fresh = summaryById.get(ref.id);
    if (!fresh) return ref;
    // Only count as updated when at least one new field would land.
    const wouldChange =
      (fresh.subject !== undefined && fresh.subject !== ref.subject) ||
      (fresh.status !== undefined && fresh.status !== ref.status) ||
      (fresh.priority !== undefined && fresh.priority !== ref.priority) ||
      (fresh.updated_at !== undefined &&
        fresh.updated_at !== ref.updated_at);
    if (!wouldChange) return ref;
    updated += 1;
    return { ...ref, ...fresh, id: ref.id };
  });

  if (updated === 0) {
    return { zendesk_tickets: existing, updated: 0 };
  }
  const merged = { ...data, zendesk_tickets: serializeTicketRefs(next) };
  await writeFileAtomic(path, serializeMarkdown(merged, content));
  return { zendesk_tickets: next, updated };
}

/**
 * Local copy of the ticket-id extractor — vault package keeps zero
 * dependencies on @smithers/mcp-client to avoid a circular import.
 * Recognizes raw numeric ids and the standard Automattic Zendesk
 * agent-ticket URL shape.
 */
function extractTicketIdLocal(ref: string): string | null {
  const trimmed = ref.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return trimmed;
  const m = trimmed.match(/\/tickets\/(\d+)\b/);
  return m ? m[1]! : null;
}

/**
 * Strip path-unsafe characters from a display name so it works on
 * macOS / Linux filesystems. Leaves spaces and most punctuation alone
 * because Obsidian-style filenames look like "The Pocket NYC | Phase 2".
 */
function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>]/g, "-") // path-illegal characters
    .replace(/\s+/g, " ") // collapse runs of whitespace
    .trim();
}
