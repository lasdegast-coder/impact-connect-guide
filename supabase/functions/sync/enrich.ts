// What the sync does after it has answered the Apps Script: translate the programmes whose text is
// new or changed, and look for logos that are missing or old. This runs in the background, because
// the Apps Script waits at most a minute for an answer.
//
// It stops starting new work after a time limit. What is left is done at the next hourly sync, so
// the first sync after this was built takes a few hours to translate everything, and later syncs
// only handle what changed. Only counts go to the log, never programme texts.

import { type CallModel, ModelError } from "../_shared/claude.ts";
import { findLogo, logoPath, type Picture } from "./logos.ts";
import { readSecretKey } from "./store.ts";
import { sourceHash, type Texts, textsOf, type TranslationLanguage, translateTexts } from "./translate.ts";

// How long the background work may start new steps. Supabase stops a server function after a few
// minutes, and a translation can take half a minute, so this leaves room.
export const WORK_TIME_MS = 90_000;
const TRANSLATING_AT_ONCE = 4;
const LOGOS_AT_ONCE = 6;
const DAY_MS = 24 * 60 * 60 * 1000;
// A website without a usable logo is looked at again after a month, a found logo after half a year,
// and a website that did not answer after a day.
const RETRY_MISSING_DAYS = 30;
const REFRESH_FOUND_DAYS = 180;
const RETRY_UNREACHABLE_DAYS = 1;

export type ProgrammeForEnrichment = { id: string; url: string | null; logo_url: string | null } & Record<string, unknown>;
export type SavedTranslation = { programme_id: string; source_hash: string };
export type SavedLogo = { programme_id: string; source: string; path: string | null; checked_at: string; unreachable: boolean };

export type EnrichStore = {
  programmes(): Promise<ProgrammeForEnrichment[]>;
  translations(): Promise<SavedTranslation[]>;
  saveTranslation(row: {
    programme_id: string;
    language: TranslationLanguage;
    source_hash: string;
    texts: Texts;
    model: string;
    cost_usd: number;
  }): Promise<void>;
  logos(): Promise<SavedLogo[]>;
  saveLogo(row: SavedLogo): Promise<void>;
  deleteLogoRows(programmeIds: string[]): Promise<void>;
  uploadLogo(path: string, picture: Picture): Promise<void>;
  logoFiles(): Promise<{ name: string; updated_at: string }[]>;
  deleteLogoFiles(paths: string[]): Promise<void>;
};

export type EnrichDependencies = {
  store: EnrichStore;
  callModel: CallModel | null; // null when ANTHROPIC_API_KEY is missing: then nothing is translated
  fetchFn: typeof fetch;
  now: () => number;
};

export type EnrichReport = {
  translated: number;
  translationsFailed: number;
  translationsLeft: number;
  translationCostUsd: number;
  translationStop: "busy" | "out_of_budget" | "failed" | "not_configured" | null;
  logosFound: number;
  logosMissing: number;
  logosUnreachable: number;
  logosLeft: number;
  logoFilesRemoved: number;
};

export async function enrichAfterSync(deps: EnrichDependencies, workTimeMs = WORK_TIME_MS): Promise<EnrichReport> {
  const stopAt = deps.now() + workTimeMs;
  const programmes = await deps.store.programmes();
  const [translationWork, logoWork] = await Promise.all([
    translate(deps, programmes, stopAt),
    logos(deps, programmes, stopAt),
  ]);
  return { ...translationWork, ...logoWork };
}

async function translate(deps: EnrichDependencies, programmes: ProgrammeForEnrichment[], stopAt: number) {
  const report = { translated: 0, translationsFailed: 0, translationsLeft: 0, translationCostUsd: 0, translationStop: null as EnrichReport["translationStop"] };
  const saved = new Map((await deps.store.translations()).map((row) => [row.programme_id, row.source_hash]));

  const todo: { id: string; texts: Texts; hash: string }[] = [];
  for (const programme of programmes) {
    const texts = textsOf(programme);
    const hash = await sourceHash(texts);
    if (saved.get(programme.id) !== hash) todo.push({ id: programme.id, texts, hash });
  }
  if (!deps.callModel) {
    report.translationsLeft = todo.length;
    report.translationStop = todo.length > 0 ? "not_configured" : null;
    return report;
  }
  const callModel = deps.callModel;

  const done = await inTurns(todo, TRANSLATING_AT_ONCE, () => deps.now() < stopAt && report.translationStop === null, async (item) => {
    try {
      const translation = await translateTexts(callModel, item.texts);
      if (!translation) {
        report.translationsFailed++;
        return;
      }
      await deps.store.saveTranslation({
        programme_id: item.id,
        language: translation.language,
        source_hash: item.hash,
        texts: translation.texts,
        model: translation.model,
        cost_usd: translation.usage.cost_usd,
      });
      report.translated++;
      report.translationCostUsd += translation.usage.cost_usd;
    } catch (error) {
      // Claude is busy or the budget is used up: stop for this run, the next sync goes on.
      if (error instanceof ModelError) report.translationStop = error.code;
      else report.translationsFailed++;
    }
  });
  report.translationsLeft = todo.length - done;
  report.translationCostUsd = Math.round(report.translationCostUsd * 1_000_000) / 1_000_000;
  return report;
}

async function logos(deps: EnrichDependencies, programmes: ProgrammeForEnrichment[], stopAt: number) {
  const report = { logosFound: 0, logosMissing: 0, logosUnreachable: 0, logosLeft: 0, logoFilesRemoved: 0 };
  const saved = new Map((await deps.store.logos()).map((row) => [row.programme_id, row]));
  const now = deps.now();

  // A programme without a website or logo link has no logo. Its old row goes.
  const withoutSource = programmes.filter((programme) => !programme.logo_url && !programme.url && saved.has(programme.id));
  if (withoutSource.length > 0) {
    await deps.store.deleteLogoRows(withoutSource.map((programme) => programme.id));
    for (const programme of withoutSource) saved.delete(programme.id);
  }

  const todo = programmes.filter((programme) => {
    const source = programme.logo_url ?? programme.url;
    if (!source) return false;
    const row = saved.get(programme.id);
    if (!row || row.source !== source) return true;
    const age = now - new Date(row.checked_at).getTime();
    const wait = row.unreachable ? RETRY_UNREACHABLE_DAYS : row.path ? REFRESH_FOUND_DAYS : RETRY_MISSING_DAYS;
    return age > wait * DAY_MS;
  });

  const done = await inTurns(todo, LOGOS_AT_ONCE, () => deps.now() < stopAt, async (programme) => {
    const source = (programme.logo_url ?? programme.url) as string;
    const before = saved.get(programme.id);
    let path: string | null = null;
    let unreachable = false;
    try {
      const picture = await findLogo(deps.fetchFn, programme.url, programme.logo_url);
      if (picture === "unreachable") {
        // The logo found before stays on the card until the website answers again.
        unreachable = true;
        path = before?.path ?? null;
      } else if (picture) {
        path = await logoPath(programme.id, picture);
        if (before?.path !== path) await deps.store.uploadLogo(path, picture);
      }
    } catch {
      return; // the upload failed: no row is saved, so it is tried again at the next sync
    }
    const row = { programme_id: programme.id, source, path, checked_at: new Date(deps.now()).toISOString(), unreachable };
    await deps.store.saveLogo(row);
    saved.set(programme.id, row);
    if (unreachable) report.logosUnreachable++;
    else if (path) report.logosFound++;
    else report.logosMissing++;
  });
  report.logosLeft = todo.length - done;

  // Files that no programme uses any more: an old logo, or a programme that left the sheet. A file
  // from the last day is kept, in case a sync that runs at the same time has just put it there.
  const inUse = new Set([...saved.values()].map((row) => row.path).filter(Boolean));
  const unused = (await deps.store.logoFiles())
    .filter((file) => !inUse.has(file.name) && deps.now() - new Date(file.updated_at).getTime() > DAY_MS)
    .map((file) => file.name);
  if (unused.length > 0) {
    await deps.store.deleteLogoFiles(unused);
    report.logoFilesRemoved = unused.length;
  }
  return report;
}

// Runs `work` for the items, a few at a time, as long as `mayStart` says yes. Returns how many
// were started (and finished).
async function inTurns<Item>(
  items: Item[],
  atOnce: number,
  mayStart: () => boolean,
  work: (item: Item) => Promise<void>,
): Promise<number> {
  let next = 0;
  const worker = async () => {
    while (next < items.length && mayStart()) {
      const item = items[next++];
      await work(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
  return next;
}

// One line for the log, with counts only.
export function describeEnrichment(environment: string, report: EnrichReport): string {
  return `sync (${environment}) afterwards: translated ${report.translated} programmes ($${report.translationCostUsd}), ` +
    `${report.translationsFailed} failed, ${report.translationsLeft} left for the next sync` +
    (report.translationStop ? ` (stopped: ${report.translationStop})` : "") +
    `. Logos: ${report.logosFound} found, ${report.logosMissing} not found, ` +
    `${report.logosUnreachable} websites did not answer (tried again tomorrow), ${report.logosLeft} left, ` +
    `${report.logoFilesRemoved} old files removed.`;
}

// ---- The store, through the Supabase Data API and Storage API with the project's secret key ----

const BUCKET = "logos";

export function databaseEnrichStore(
  supabaseUrl: string | undefined,
  secretKeys: string | undefined,
  fetchFn: typeof fetch = fetch,
): EnrichStore {
  // A picture is sent as it is, everything else as JSON.
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    if (!supabaseUrl) throw new Error("SUPABASE_URL is missing.");
    const picture = body instanceof Uint8Array ? body as Uint8Array<ArrayBuffer> : null;
    const response = await fetchFn(`${supabaseUrl}${path}`, {
      method,
      headers: {
        // Secret keys go in the apikey header only (not in Authorization).
        "apikey": readSecretKey(secretKeys),
        ...(picture ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      body: picture ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`${method} ${path.split("?")[0]} answered ${response.status} ${text.slice(0, 200)}`);
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };
  const upsert = { "Prefer": "resolution=merge-duplicates,return=minimal" };
  const idList = (ids: string[]) => `(${ids.map((id) => `"${id.replace(/["\\]/g, "")}"`).join(",")})`;

  return {
    programmes: () =>
      call("GET", `/rest/v1/programmes?select=id,url,logo_url,description,one_liner,good_fit_for,duration,location_details,costs_details,deadline_details,topics,skills&order=id.asc`),
    translations: () => call("GET", "/rest/v1/programme_translations?select=programme_id,source_hash"),
    saveTranslation: (row) => call("POST", "/rest/v1/programme_translations?on_conflict=programme_id", { ...row, translated_at: new Date().toISOString() }, upsert),
    logos: () => call("GET", "/rest/v1/programme_logos?select=programme_id,source,path,checked_at,unreachable"),
    saveLogo: (row) => call("POST", "/rest/v1/programme_logos?on_conflict=programme_id", row, upsert),
    deleteLogoRows: (ids) => call("DELETE", `/rest/v1/programme_logos?programme_id=in.${encodeURIComponent(idList(ids))}`),
    uploadLogo: (path, picture) =>
      call("POST", `/storage/v1/object/${BUCKET}/${encodeURIComponent(path)}`, picture.bytes, {
        "Content-Type": picture.type,
        "x-upsert": "true",
        "Cache-Control": "max-age=31536000",
      }),
    async logoFiles() {
      const files: { name: string; updated_at: string }[] = [];
      for (let offset = 0;; offset += 1000) {
        const page = await call("POST", `/storage/v1/object/list/${BUCKET}`, { prefix: "", limit: 1000, offset });
        const list = Array.isArray(page) ? page as { name?: unknown; id?: unknown; updated_at?: unknown }[] : [];
        // Folders have no id. The bucket has none, but they are skipped to be safe.
        for (const item of list) {
          if (!item.id || typeof item.name !== "string") continue;
          files.push({ name: item.name, updated_at: typeof item.updated_at === "string" ? item.updated_at : new Date().toISOString() });
        }
        if (list.length < 1000) return files;
      }
    },
    deleteLogoFiles: (paths) => call("DELETE", `/storage/v1/object/${BUCKET}`, { prefixes: paths }),
  };
}
