import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { type CallModel, ModelError, type ModelReply } from "../_shared/claude.ts";
import { describeEnrichment, type EnrichStore, enrichAfterSync, type ProgrammeForEnrichment, type SavedLogo } from "./enrich.ts";
import { png } from "./test_pictures.ts";
import { sourceHash, textsOf } from "./translate.ts";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function programme(id: string, changes: Partial<ProgrammeForEnrichment> = {}): ProgrammeForEnrichment {
  return {
    id,
    url: `https://www.example.org/${id}`,
    logo_url: null,
    description: `About ${id}.`,
    one_liner: null,
    good_fit_for: "Students.",
    duration: null,
    location_details: null,
    costs_details: null,
    deadline_details: null,
    topics: ["gis"],
    skills: [],
    ...changes,
  };
}

function fakeStore(programmes: ProgrammeForEnrichment[], before: { translations?: { programme_id: string; source_hash: string }[]; logos?: SavedLogo[]; files?: { name: string; updated_at: string }[] } = {}) {
  const saved = {
    translations: [] as { programme_id: string; source_hash: string; language: string }[],
    logos: [] as SavedLogo[],
    uploads: [] as string[],
    deletedFiles: [] as string[],
    deletedRows: [] as string[],
  };
  const store: EnrichStore = {
    programmes: () => Promise.resolve(programmes),
    translations: () => Promise.resolve(before.translations ?? []),
    saveTranslation: (row) => {
      saved.translations.push(row);
      return Promise.resolve();
    },
    logos: () => Promise.resolve(before.logos ?? []),
    saveLogo: (row) => {
      saved.logos.push(row);
      return Promise.resolve();
    },
    deleteLogoRows: (ids) => {
      saved.deletedRows.push(...ids);
      return Promise.resolve();
    },
    uploadLogo: (path) => {
      saved.uploads.push(path);
      return Promise.resolve();
    },
    logoFiles: () => Promise.resolve(before.files ?? []),
    deleteLogoFiles: (paths) => {
      saved.deletedFiles.push(...paths);
      return Promise.resolve();
    },
  };
  return { store, saved };
}

// Claude stand-in: translates "About X." into "Over X." and every tag into "tag-nl".
const translator: CallModel = (request) => {
  const input = JSON.parse(String(request.messages[0].content[0].text).replace(/^<texts>\n|\n<\/texts>$/g, ""));
  const texts = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, Array.isArray(value) ? value.map(() => "tag-nl") : String(value).replace("About", "Over")]),
  );
  const reply: ModelReply = {
    model: "claude-opus-5-5",
    blocks: [{ type: "text", text: JSON.stringify({ language: "nl", texts }) }],
    stopReason: "end_turn",
    usage: { input_tokens: 400, output_tokens: 100, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0.0036 },
  };
  return Promise.resolve(reply);
};

// Every website has a 180-pixel touch icon, except the ones without a page and the ones that don't answer.
const web = ((input: string | URL | Request) => {
  const address = String(input);
  if (address.includes("SILENT")) return Promise.reject(new DOMException("The signal has been aborted", "AbortError"));
  if (address.endsWith("/touch.png")) return Promise.resolve(new Response(png(180), { headers: { "content-type": "image/png" } }));
  if (address.includes("NO-LOGO")) return Promise.resolve(new Response("gone", { status: 404 }));
  return Promise.resolve(new Response('<link rel="apple-touch-icon" href="/touch.png">', { headers: { "content-type": "text/html" } }));
}) as typeof fetch;

Deno.test("only new or changed programmes are translated, and logos are found and kept", async () => {
  const unchanged = programme("IDP-01");
  const changed = programme("IDP-02");
  const fresh = programme("IDP-03", { url: "https://www.example.org/NO-LOGO" });
  const { store, saved } = fakeStore([unchanged, changed, fresh], {
    translations: [
      { programme_id: "IDP-01", source_hash: await sourceHash(textsOf(unchanged)) },
      { programme_id: "IDP-02", source_hash: "0".repeat(64) },
    ],
    logos: [{ programme_id: "IDP-01", source: unchanged.url as string, path: "IDP-01-aaaaaaaaaaaa.png", checked_at: new Date(NOW - DAY).toISOString(), unreachable: false }],
    files: [
      { name: "IDP-01-aaaaaaaaaaaa.png", updated_at: new Date(NOW - 9 * DAY).toISOString() },
      { name: "OLD-01-bbbbbbbbbbbb.png", updated_at: new Date(NOW - 9 * DAY).toISOString() },
      { name: "NEW-01-cccccccccccc.png", updated_at: new Date(NOW - 60_000).toISOString() },
    ],
  });

  const report = await enrichAfterSync({ store, callModel: translator, fetchFn: web, now: () => NOW });

  // Several run at the same time, so the order in which they finish may differ.
  const byId = <Row extends { programme_id: string }>(rows: Row[]) => [...rows].sort((a, b) => a.programme_id.localeCompare(b.programme_id));
  const translations = byId(saved.translations);
  assertEquals(translations.map((row) => [row.programme_id, row.language]), [["IDP-02", "nl"], ["IDP-03", "nl"]]);
  assertEquals(translations[0].source_hash, await sourceHash(textsOf(changed)));
  assertEquals((translations[0] as unknown as { texts: { description: string } }).texts.description, "Over IDP-02.");
  // IDP-01's logo was checked yesterday, so only the other two are looked at.
  assertEquals(byId(saved.logos).map((row) => [row.programme_id, row.path?.slice(0, 7) ?? null]), [["IDP-02", "IDP-02-"], ["IDP-03", null]]);
  assertEquals(saved.uploads.length, 1);
  // The file of a programme that left the sheet goes. A file from the last day stays.
  assertEquals(saved.deletedFiles, ["OLD-01-bbbbbbbbbbbb.png"]);
  assertEquals(report, {
    translated: 2,
    translationsFailed: 0,
    translationsLeft: 0,
    translationCostUsd: 0.0072,
    translationStop: null,
    logosFound: 1,
    logosMissing: 1,
    logosUnreachable: 0,
    logosLeft: 0,
    logoFilesRemoved: 1,
  });
  assertStringIncludes(describeEnrichment("test", report), "translated 2 programmes ($0.0072)");
});

Deno.test("a used-up budget stops the translations for this run, the logos go on", async () => {
  const programmes = ["IDP-01", "IDP-02", "IDP-03", "IDP-04", "IDP-05", "IDP-06"].map((id) => programme(id));
  const { store, saved } = fakeStore(programmes);
  let calls = 0;
  const outOfBudget: CallModel = () => {
    calls++;
    return Promise.reject(new ModelError("out_of_budget", "limit reached"));
  };
  const report = await enrichAfterSync({ store, callModel: outOfBudget, fetchFn: web, now: () => NOW });
  assertEquals(saved.translations, []);
  assertEquals(report.translationStop, "out_of_budget");
  assertEquals(calls, 4, "the ones already started at the same time, no more");
  assertEquals(report.translationsLeft, 2);
  assertEquals(report.logosFound, 6);
});

Deno.test("without a key for Claude nothing is translated, and after the time limit nothing new starts", async () => {
  const { store, saved } = fakeStore([programme("IDP-01"), programme("IDP-02")]);
  const noKey = await enrichAfterSync({ store, callModel: null, fetchFn: web, now: () => NOW });
  assertEquals([noKey.translated, noKey.translationsLeft, noKey.translationStop], [0, 2, "not_configured"]);
  assertEquals(saved.translations, []);

  const late = fakeStore([programme("IDP-01"), programme("IDP-02")]);
  const report = await enrichAfterSync({ store: late.store, callModel: translator, fetchFn: web, now: () => NOW }, 0);
  assertEquals([report.translated, report.translationsLeft, report.logosLeft], [0, 2, 2]);
});

Deno.test("a changed website or logo link is looked at again, and a programme without one loses its logo", async () => {
  const moved = programme("IDP-01", { url: "https://www.example.org/new-page" });
  const ownLogo = programme("IDP-02", { logo_url: "https://cdn.example.org/touch.png" });
  const noSite = programme("IDP-03", { url: null });
  const checked = new Date(NOW - DAY).toISOString();
  const { store, saved } = fakeStore([moved, ownLogo, noSite], {
    translations: await Promise.all([moved, ownLogo, noSite].map(async (item) => ({ programme_id: item.id, source_hash: await sourceHash(textsOf(item)) }))),
    logos: [
      { programme_id: "IDP-01", source: "https://www.example.org/old-page", path: null, checked_at: checked, unreachable: false },
      { programme_id: "IDP-02", source: "https://www.example.org/IDP-02", path: "IDP-02-aaaaaaaaaaaa.png", checked_at: checked, unreachable: false },
      { programme_id: "IDP-03", source: "https://www.example.org/IDP-03", path: "IDP-03-aaaaaaaaaaaa.png", checked_at: checked, unreachable: false },
    ],
  });
  await enrichAfterSync({ store, callModel: translator, fetchFn: web, now: () => NOW });
  assertEquals(saved.logos.map((row) => row.programme_id).sort(), ["IDP-01", "IDP-02"]);
  assertEquals(saved.deletedRows, ["IDP-03"]);
  assertEquals(saved.translations, []);
});

Deno.test("a website that doesn't answer keeps the logo it had, and is tried again after a day", async () => {
  const before = programme("IDP-01", { url: "https://www.example.org/SILENT" });
  const never = programme("IDP-02", { url: "https://www.example.org/SILENT-TOO" });
  const { store, saved } = fakeStore([before, never], {
    translations: await Promise.all([before, never].map(async (item) => ({ programme_id: item.id, source_hash: await sourceHash(textsOf(item)) }))),
    logos: [{ programme_id: "IDP-01", source: "https://www.example.org/SILENT", path: "IDP-01-aaaaaaaaaaaa.png", checked_at: new Date(NOW - 200 * DAY).toISOString(), unreachable: false }],
    files: [{ name: "IDP-01-aaaaaaaaaaaa.png", updated_at: new Date(NOW - 200 * DAY).toISOString() }],
  });
  const report = await enrichAfterSync({ store, callModel: translator, fetchFn: web, now: () => NOW });
  assertEquals(
    [...saved.logos].sort((a, b) => a.programme_id.localeCompare(b.programme_id)),
    [
      { programme_id: "IDP-01", source: "https://www.example.org/SILENT", path: "IDP-01-aaaaaaaaaaaa.png", checked_at: new Date(NOW).toISOString(), unreachable: true },
      { programme_id: "IDP-02", source: "https://www.example.org/SILENT-TOO", path: null, checked_at: new Date(NOW).toISOString(), unreachable: true },
    ],
  );
  assertEquals(saved.deletedFiles, [], "the old logo stays");
  assertEquals([report.logosFound, report.logosMissing, report.logosUnreachable], [0, 0, 2]);
  assertStringIncludes(describeEnrichment("test", report), "2 websites did not answer");

  // Not again within the day, but after it. A website without a usable icon waits a month.
  const rows = (hoursAgo: number): SavedLogo[] => [
    { programme_id: "IDP-01", source: "https://www.example.org/IDP-01", path: null, checked_at: new Date(NOW - hoursAgo * 3_600_000).toISOString(), unreachable: true },
    { programme_id: "IDP-02", source: "https://www.example.org/IDP-02", path: null, checked_at: new Date(NOW - hoursAgo * 3_600_000).toISOString(), unreachable: false },
  ];
  const two = [programme("IDP-01"), programme("IDP-02")];
  const translated = await Promise.all(two.map(async (item) => ({ programme_id: item.id, source_hash: await sourceHash(textsOf(item)) })));
  const soon = fakeStore(two, { translations: translated, logos: rows(23) });
  await enrichAfterSync({ store: soon.store, callModel: translator, fetchFn: web, now: () => NOW });
  assertEquals(soon.saved.logos, []);
  const later = fakeStore(two, { translations: translated, logos: rows(25) });
  await enrichAfterSync({ store: later.store, callModel: translator, fetchFn: web, now: () => NOW });
  assertEquals(later.saved.logos.map((row) => [row.programme_id, row.path?.slice(0, 7)]), [["IDP-01", "IDP-01-"]]);
});
