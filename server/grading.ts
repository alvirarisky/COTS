import { JSDOM } from "jsdom";
import { Script } from "node:vm";
import type { Item, Theme } from "../shared/types.js";

export type Grade = {
  score: number;
  max: number;
  details: Record<string, boolean>;
  timedOut?: boolean;
};

// Dinaikin dari 2000ms: di produksi (100 siswa, 4 kelas) bisa ada cold start / kontensi CPU
// yang bikin kode siswa yang sebenernya bener kena timeout palsu. 4000ms masih ngebatesin
// infinite loop yang nyata (yang biasanya hang jauh lebih dari itu) tapi ngasih buffer lebih
// buat kode lambat-tapi-valid.
const SCRIPT_TIMEOUT_MS = 4000;

const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async (n = 6) => {
  for (let i = 0; i < n; i++) await tick();
};

function extractInlineScripts(html: string): { markup: string; scripts: string[] } {
  const scripts: string[] = [];
  const scriptTag = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  const markup = html.replace(scriptTag, (_m, attrs: string, body: string) => {
    if (/\bsrc\s*=/i.test(attrs)) return "";
    scripts.push(body);
    return "";
  });
  return { markup, scripts };
}

async function loadAndRun(
  html: string,
  fetchImpl?: (url: string, opts?: any) => Promise<any>,
): Promise<{ dom: JSDOM; timedOut: boolean }> {
  const { markup, scripts } = extractInlineScripts(html);
  // CATATAN KEAMANAN: TANPA `resources: "usable"` dengan sengaja. Opsi itu bikin jsdom
  // beneran nge-fetch <link>/<img>/dst dari HTML yang dikirim siswa, lewat jaringan
  // server ini (SSRF) — siswa iseng bisa taro URL internal/aneh di HTML buat bikin
  // server grading ngehit alamat atas nama server. Grading di sini cuma butuh baca teks
  // <style> & struktur DOM, gak butuh resource eksternal beneran kesedot.
  const dom = new JSDOM(markup, { runScripts: "dangerously" });
  if (fetchImpl) (dom.window as any).fetch = fetchImpl;
  // Kode siswa dijalanin lewat vm.Script.runInContext (bukan dom.window.eval) khusus
  // biar dapet opsi `timeout`: ini satu-satunya cara resmi jsdom buat motong eksekusi
  // sinkron yang nge-hang (infinite loop), lihat jsdom README bagian getInternalVMContext.
  // CATATAN KEAMANAN: ini nahan HANG, bukan ESCAPE — Node sendiri bilang modul `vm`
  // bukan security boundary, jadi kode yang sengaja nyoba kabur dari sandbox tetap
  // berpotensi nyentuh proses Node asli. Jangan pakai buat kode yang gak dipercaya sama
  // sekali tanpa isolasi proses/VM tambahan (lihat catatan di PR/README).
  const context = dom.getInternalVMContext();
  let timedOut = false;
  // CATATAN KEAMANAN/STABILITAS: try/catch di bawah cuma nangkep error yang kelempar
  // SINKRON dari runInContext. Kalau kode siswa manggil fungsi async dan promise-nya reject
  // tanpa .catch, itu jadi "unhandled rejection" di LUAR try/catch ini. Default Node (>=15)
  // buat unhandled rejection adalah CRASH SELURUH PROSES.
  //
  // process.on('unhandledRejection', ...) ITU LISTENER GLOBAL, bukan per-invocation — kalau
  // cuma dipasang sekali pakai .on() dan gak dicabut, dia numpuk tiap submission yang
  // diproses di warm lambda instance yang sama. Makanya di bawah ini:
  //   1. Dipasang pakai process.once(), BUKAN .on() — otomatis gak numpuk kalau gak pernah
  //      fire. Begitu dia fire, langsung di-"arm" ulang (register once lagi) SELAMA grading
  //      submission ini masih jalan (`active` masih true), jadi tetep bisa nangkep rejection
  //      kedua/ketiga dalam window yang sama tanpa balik ke .on() yang numpuk.
  //   2. process.removeListener() dijalanin di finally — jalan di SEMUA jalur keluar
  //      (sukses, exception sinkron dari loop, maupun timeout), bukan cuma jalur sukses.
  //   3. KETERBATASAN JUJUR: Node gak kasih cara resmi buat tau "unhandled rejection ini
  //      asalnya dari grading submission yang MANA" (gak ada execution-context id yang
  //      nempel ke reject event). Kalau Vercel kebetulan ngejalanin 2 invocation BENERAN
  //      bersamaan (concurrent, bukan warm-reuse berurutan) di proses yang sama, listener
  //      submission A secara teori bisa "nangkep" rejection dari submission B. Ini SECARA
  //      DESAIN gak merusak skor: handler-nya no-op (gak pernah dipake buat ngitung apa
  //      pun), skor tetep 100% dari hasil baca DOM apa adanya — dampak terburuknya cuma
  //      "satu rejection yang gak relevan ikut ke-swallow", bukan kebocoran skor/data.
  let active = true;
  const onRejection = () => {
    if (active) process.once("unhandledRejection", onRejection);
  };
  process.once("unhandledRejection", onRejection);
  try {
    for (const code of scripts) {
      try {
        new Script(code, { filename: "submission.js" }).runInContext(context, {
          timeout: SCRIPT_TIMEOUT_MS,
          displayErrors: false,
        });
      } catch (e: any) {
        if (typeof e?.message === "string" && /timed out/i.test(e.message)) timedOut = true;
        // kode siswa boleh error runtime biasa, tetep lanjut ke pengecekan DOM apa adanya
      }
      await settle(2);
    }
    await settle(8);
  } finally {
    active = false;
    process.removeListener("unhandledRejection", onRejection);
  }
  return { dom, timedOut };
}

function textOf(el: Element | null): string {
  return (el?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function priceMatches(text: string, price: number): boolean {
  const normalized = text.replace(/[^\d]/g, "");
  return normalized.includes(String(price));
}

function containsCI(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export async function gradeT1(html: string, theme: Theme): Promise<Grade> {
  const details: Record<string, boolean> = {
    cards: false,
    navbarSearch: false,
    customCss: false,
    semantic: false,
  };
  let timedOut = false;
  let cardsMatched = 0;
  try {
    const { dom, timedOut: to } = await loadAndRun(html);
    timedOut = to;
    const doc = dom.window.document;
    const cards = Array.from(doc.querySelectorAll(".card"));
    // Partial credit per item (bukan all-or-nothing): satu typo kecil (beda kapitalisasi,
    // misal) cuma bikin item itu aja yang gak kehitung, bukan ngilangin 5 poin sekaligus.
    // Perbandingan teks case-insensitive buat alasan yang sama.
    cardsMatched = theme.items.filter((item) =>
      cards.some((card) => {
        const text = textOf(card);
        const badge = card.querySelector(".badge");
        return (
          containsCI(text, item.name) &&
          priceMatches(text, item.price) &&
          !!badge &&
          containsCI(textOf(badge), item.category)
        );
      }),
    ).length;
    details.cards = cardsMatched === theme.items.length;
    const nav = doc.querySelector("nav");
    const search = doc.querySelector("#searchInput");
    details.navbarSearch = !!nav && !!search && textOf(nav).includes(theme.label);
    const styleText = Array.from(doc.querySelectorAll("style"))
      .map((s) => s.textContent ?? "")
      .join("\n");
    details.customCss = /(:hover\s*\{[^}]{3,}\})|((color|background)[^:]*:\s*[^;]{2,};)/i.test(
      styleText,
    );
    const hasNav = !!nav;
    const hasMain = !!doc.querySelector("main");
    const hasExtra = !!doc.querySelector("section, article, header, footer");
    details.semantic = hasNav && hasMain && hasExtra;
    dom.window.close();
  } catch {
    // biarin semua details false kalau HTML-nya bikin jsdom crash
  }
  // CATATAN: kalau timedOut, JANGAN hard-zero skornya. details udah ngebaca DOM state
  // apa adanya sebelum timeout kejadian (misal loop infinite di baris terakhir tapi
  // cards-nya sempet kerender) — skor ini tetap kena cap 30% di server/api.ts lewat jalur
  // fallback yang sama kayak kasus timeout lain, jadi gak perlu dipaksa 0 di sini juga.
  const cardsPoints = (cardsMatched / theme.items.length) * 5;
  const score =
    cardsPoints +
    (details.navbarSearch ? 5 : 0) +
    (details.customCss ? 5 : 0) +
    (details.semantic ? 5 : 0);
  return { score, max: 20, details, timedOut };
}

function makeMockFetch(theme: Theme, favorites: Set<string>, calls: { url: string; method: string }[]) {
  return async (url: string, opts: any = {}) => {
    const method = (opts.method || "GET").toUpperCase();
    calls.push({ url: String(url), method });
    const json = (body: unknown) => ({
      ok: true,
      status: 200,
      json: async () => body,
    });
    if (String(url).includes("/api/mock/items") && method === "GET") {
      return json({
        items: theme.items.map((it) => ({ ...it, favorite: favorites.has(it.id) })),
      }) as any;
    }
    if (String(url).includes("/api/mock/favorite") && method === "POST") {
      let id = "";
      try {
        id = JSON.parse(opts.body ?? "{}").id ?? "";
      } catch {}
      const item = theme.items.find((it) => it.id === id);
      if (!item) return { ok: false, status: 404, json: async () => ({ error: "not found" }) } as any;
      if (favorites.has(id)) favorites.delete(id);
      else favorites.add(id);
      return json({ item: { ...item, favorite: favorites.has(id) } }) as any;
    }
    return { ok: false, status: 404, json: async () => ({ error: "unknown mock route" }) } as any;
  };
}

function isHidden(el: Element): boolean {
  const style = (el as HTMLElement).style;
  return style?.display === "none" || (el as HTMLElement).hidden || !el.ownerDocument?.body.contains(el);
}

export async function gradeT2(html: string, theme: Theme): Promise<Grade> {
  const details: Record<string, boolean> = { search: false, fetchRender: false, favorite: false };
  let timedOut = false;
  try {
    const favorites = new Set<string>();
    const calls: { url: string; method: string }[] = [];
    const { dom, timedOut: to } = await loadAndRun(html, makeMockFetch(theme, favorites, calls));
    timedOut = to;
    const doc = dom.window.document;

    // 1) fetch + render ulang dari respons
    const gotItems = calls.some((c) => c.method === "GET" && c.url.includes("/api/mock/items"));
    const cardsAfterLoad = Array.from(doc.querySelectorAll(".card"));
    const cardsMatchData = theme.items.every((item) =>
      cardsAfterLoad.some((card) => textOf(card).includes(item.name) && priceMatches(textOf(card), item.price)),
    );
    details.fetchRender = gotItems && cardsMatchData && cardsAfterLoad.length > 0;

    // 2) search/filter real-time
    const search = doc.querySelector<HTMLInputElement>("#searchInput");
    if (search) {
      const target = theme.items[0];
      const query = target.name.slice(0, Math.min(4, target.name.length)).toLowerCase();
      const nativeSetter = Object.getOwnPropertyDescriptor(
        dom.window.HTMLInputElement.prototype,
        "value",
      )!.set!;
      nativeSetter.call(search, query);
      search.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      await settle(6);
      const visibleCards = Array.from(doc.querySelectorAll(".card")).filter((c) => !isHidden(c));
      const expectedCount = theme.items.filter((it) =>
        it.name.toLowerCase().includes(query),
      ).length;
      details.search =
        visibleCards.length > 0 &&
        visibleCards.length === expectedCount &&
        visibleCards.length < theme.items.length;
      // reset biar ga ganggu test favorite
      nativeSetter.call(search, "");
      search.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      await settle(6);
    }

    // 3) favorite button -> POST + UI update
    const before = Array.from(doc.querySelectorAll(".card")).map((c) => c.outerHTML);
    const clickable = Array.from(
      doc.querySelectorAll<HTMLElement>("button, [role=button], a"),
    ).find((el) => el.closest(".card"));
    if (clickable) {
      clickable.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
      await settle(8);
      const favCalled = calls.some((c) => c.method === "POST" && c.url.includes("/api/mock/favorite"));
      const after = Array.from(doc.querySelectorAll(".card")).map((c) => c.outerHTML);
      const changed = before.length !== after.length || before.some((h, i) => h !== after[i]);
      details.favorite = favCalled && changed;
    }
    dom.window.close();
  } catch {
    // biarin semua details false kalau script-nya crash
  }
  // Sama kayak gradeT1: timedOut gak lagi hard-zero skor, biar gak over-punish kode yang
  // sebenernya mayoritas bener tapi ketimpa cold start/kontensi server pas run bareng.
  const score = (details.search ? 10 : 0) + (details.fetchRender ? 15 : 0) + (details.favorite ? 10 : 0);
  return { score, max: 35, details, timedOut };
}
