import { JSDOM } from "jsdom";
import { Script } from "node:vm";
import type { Item, Theme } from "../shared/types.js";

export type Grade = {
  score: number;
  max: number;
  details: Record<string, boolean>;
  timedOut?: boolean;
};

const SCRIPT_TIMEOUT_MS = 2000;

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
  const dom = new JSDOM(markup, { runScripts: "dangerously", resources: "usable" });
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
  return { dom, timedOut };
}

function textOf(el: Element | null): string {
  return (el?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function priceMatches(text: string, price: number): boolean {
  const normalized = text.replace(/[^\d]/g, "");
  return normalized.includes(String(price));
}

export async function gradeT1(html: string, theme: Theme): Promise<Grade> {
  const details: Record<string, boolean> = {
    cards: false,
    navbarSearch: false,
    customCss: false,
    semantic: false,
  };
  let timedOut = false;
  try {
    const { dom, timedOut: to } = await loadAndRun(html);
    timedOut = to;
    const doc = dom.window.document;
    const cards = Array.from(doc.querySelectorAll(".card"));
    details.cards = theme.items.every((item) =>
      cards.some((card) => {
        const text = textOf(card);
        const badge = card.querySelector(".badge");
        return (
          text.includes(item.name) &&
          priceMatches(text, item.price) &&
          !!badge &&
          textOf(badge).includes(item.category)
        );
      }),
    );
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
  const score = timedOut
    ? 0
    : (details.cards ? 5 : 0) +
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
  const score = timedOut
    ? 0
    : (details.search ? 10 : 0) + (details.fetchRender ? 15 : 0) + (details.favorite ? 10 : 0);
  return { score, max: 35, details, timedOut };
}
