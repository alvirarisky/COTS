import "./style.css";
import type { Answer, Identity, Question, Receipt, Run } from "../shared/types.js";

const app = document.querySelector<HTMLDivElement>("#app")!;
const KEY = "cots-startup-kesiangan-v1";

type ChatMsg = { from: "rini" | "system"; text: string; at: number };
type Save = {
  v: 1;
  token: string;
  run: Run;
  code1: string;
  code2: string;
  chat: ChatMsg[];
  t3Feedback: { question: Question; ratio: number; expected: Answer; explanation: string }[];
  receipt?: Receipt;
  receiptCode?: string;
};

let save: Save | null = load();

function load(): Save | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Save) : null;
  } catch {
    return null;
  }
}
function persist() {
  if (save) localStorage.setItem(KEY, JSON.stringify(save));
}
function resetAll() {
  localStorage.removeItem(KEY);
  save = null;
  render();
}

async function call(action: string, body: Record<string, unknown> = {}): Promise<any> {
  const res = await fetch(`/api/run/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request gagal.");
  return data;
}

function say(text: string) {
  if (!save) return;
  save.chat.push({ from: "rini", text, at: Date.now() });
  persist();
}

// Dipakai buat pesan Kak Rini yang muncul di tengah suatu layar (bukan abis submit/render ulang):
// langsung nempel bubble baru ke panel chat yang lagi kebuka, bukan nunggu render() penuh.
function sayLive(text: string) {
  say(text);
  const body = document.querySelector<HTMLDivElement>("#chatBody");
  if (!body) return;
  const bubble = document.createElement("div");
  bubble.className = "bubble rini";
  bubble.textContent = text;
  body.appendChild(bubble);
  body.scrollTop = body.scrollHeight;
}

function rupiah(n: number) {
  return "Rp" + n.toLocaleString("id-ID", { maximumFractionDigits: 0 });
}

function fallbackMessage(ticketLabel: string, rawScore: number, max: number, timedOut: boolean): string {
  if (timedOut) {
    return `Waduh, kayaknya ada kode di ${ticketLabel} yang nyangkut (infinite loop?) pas gue cek — eksekusinya ke-stop otomatis. Nilainya nol buat submission ini, tapi gue kasih kerangka cadangan biar tetap bisa lanjut.`;
  }
  const ratio = max > 0 ? rawScore / max : 0;
  if (ratio <= 0) {
    return `Waktu ${ticketLabel} abis dan belum ada yang kepegang sama sekali ya. Nggak apa-apa, gue kasih kerangka cadangan biar tetep lanjut — nilainya di-cap rendah.`;
  }
  if (ratio < 0.25) {
    return `Progress ${ticketLabel} masih dikit banget pas waktu abis (skor ${rawScore}/${max}). Gue kasih kerangka cadangan biar lanjut, nilai di-cap rendah tapi nggak nol kok.`;
  }
  return `Dikit lagi beres sebenernya di ${ticketLabel} (skor ${rawScore}/${max})! Sayang waktunya abis duluan. Gue tetep kasih kerangka cadangan biar nilainya nggak keok banget.`;
}

const TICKET_META = [
  { key: "t1" as const, title: "Tiket 1 — Bangun Tampilan", weight: 20 },
  { key: "t2" as const, title: "Tiket 2 — Bikin Interaktif", weight: 35 },
  { key: "t3" as const, title: "Tiket 3 — Sambungin ke Server", weight: 45 },
];

// ---------- brand / progress ----------

function brandMark(): string {
  return `<div class="brand"><div class="stamp"><span class="t1">PT Startup</span><span class="t1">Kesiangan</span><span class="t2">est. kesiangan</span></div><span class="tag">COTS · Hari Pertama Magang</span></div>`;
}

function progressDots(run?: Run): string {
  const segs = TICKET_META.map((t) => {
    const st = run ? ((run as any)[t.key].status as string) : "todo";
    return `<span class="seg ${st === "done" ? "done" : st === "active" ? "active" : ""}" title="${t.title}"></span>`;
  }).join("");
  return `<div class="progress-dots">${segs}</div>`;
}

function contextualChat(run: Run): ChatMsg[] {
  const now = Date.now();
  const msgs: ChatMsg[] = [
    {
      from: "rini",
      text: `Eh balik lagi! 👋 Oke, gue inget — developer sebelumnya resign mendadak, project-nya nge-gantung, klien udah booking demo besok jam 9 pagi. Sesi kamu gue lanjutin dari progress terakhir ya.`,
      at: now,
    },
  ];
  if (run.t1.status === "done") {
    msgs.push({
      from: "rini",
      text: `Tiket 1 udah kelar duluan, skor ${run.t1.score}/20${run.t1.fallback ? " (pakai kerangka cadangan)" : ""}.`,
      at: now,
    });
  }
  if (run.t2.status === "done") {
    msgs.push({
      from: "rini",
      text: `Tiket 2 juga udah, skor ${run.t2.score}/35${run.t2.fallback ? " (pakai kerangka cadangan)" : ""}.`,
      at: now,
    });
  }
  if (run.t3.answers.length > 0) {
    msgs.push({ from: "rini", text: `Tiket 3 udah jalan ${run.t3.answers.length}/6 soal.`, at: now });
  }
  const activeLabel =
    run.t1.status === "active"
      ? "Tiket 1"
      : run.t2.status === "active"
        ? "Tiket 2"
        : run.t3.status === "active"
          ? "Tiket 3"
          : "papan tugas";
  msgs.push({ from: "rini", text: `Lanjut dari ${activeLabel} ya. Semangat, waktunya jalan terus!`, at: now });
  return msgs;
}

// ---------- screens ----------

function render() {
  app.innerHTML = "";
  if (!save) return renderLanding();
  const run = save.run;
  if (save.receipt) return renderReceipt(run, save.receipt, save.receiptCode!);
  if (run.t1.status === "active") return renderShell(renderTicket1());
  if (run.t2.status === "active") return renderShell(renderTicket2());
  if (run.t3.status === "active") return renderShell(renderTicket3());
  return renderShell(renderBoard());
}

function renderLanding() {
  const el = document.createElement("div");
  el.className = "landing";
  el.innerHTML = `
    <div class="sticky-note" aria-hidden="true"></div>
    <svg class="coffee-cup" aria-hidden="true" width="64" height="64" viewBox="0 0 64 64" fill="none">
      <path d="M12 24h32v16a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12V24Z" stroke="#bfa787" stroke-width="2.2"/>
      <path d="M44 28h4a7 7 0 0 1 0 14h-4" stroke="#bfa787" stroke-width="2.2"/>
      <path d="M20 18c0-3 3-3 3-6M28 18c0-3 3-3 3-6M36 18c0-3 3-3 3-6" stroke="#fb7a5a" stroke-width="2" stroke-linecap="round"/>
    </svg>
    <div class="landing-top">${brandMark()}</div>
    <div class="landing-card">
      ${progressDots()}
      <p class="eyebrow">Tiga tiket, satu shift</p>
      <h1>Hari Pertama Magang</h1>
      <div class="intro-chat" id="introChat"></div>
      <form id="heroForm" class="hero-form" style="display:none">
        <label>Nama lengkap<input name="name" required maxlength="80" autocomplete="off" /></label>
        <label>NIM<input name="student" required maxlength="40" autocomplete="off" /></label>
        <label>Kelas<input name="kelas" required maxlength="40" autocomplete="off" /></label>
        <label>Kode akses (dari asprak/pengawas)<input name="accessCode" required maxlength="80" autocomplete="off" /></label>
        <button type="submit" class="primary">Mulai Magang</button>
      </form>
      <p class="err" id="landingErr"></p>
      <div class="landing-extra" id="landingExtra">
        <button type="button" id="showResume" class="link-btn">Udah pernah mulai? Masukin token</button>
        <button type="button" id="hardReset" class="link-btn">Mulai ulang dari awal</button>
      </div>
      <div class="resume-box" id="resumeBox" style="display:none">
        <label>Token lama<textarea id="resumeToken" rows="3" placeholder="Tempel token yang kamu simpan..."></textarea></label>
        <button type="button" id="resumeBtn" class="primary">Lanjutkan Sesi</button>
        <p class="err" id="resumeErr"></p>
      </div>
    </div>`;
  app.appendChild(el);

  const chatBox = el.querySelector<HTMLDivElement>("#introChat")!;
  const form = el.querySelector<HTMLFormElement>("#heroForm")!;
  const resumeBox = el.querySelector<HTMLDivElement>("#resumeBox")!;
  const showResumeBtn = el.querySelector<HTMLButtonElement>("#showResume")!;
  const hardResetBtn = el.querySelector<HTMLButtonElement>("#hardReset")!;

  showResumeBtn.addEventListener("click", () => {
    resumeBox.style.display = "flex";
    hardResetBtn.style.display = "none";
  });
  hardResetBtn.addEventListener("click", () => {
    resetAll();
  });
  el.querySelector("#resumeBtn")!.addEventListener("click", async () => {
    const tokenInput = el.querySelector<HTMLTextAreaElement>("#resumeToken")!.value.trim();
    const errEl = el.querySelector("#resumeErr")!;
    if (!tokenInput) {
      errEl.textContent = "Isi dulu tokennya.";
      return;
    }
    try {
      const { run, codeCheckpoint } = await call("resume", { token: tokenInput });
      // Prioritasin checkpoint kode terakhir yang sempet ke-simpen server (lihat
      // "checkpoint-code" di server/api.ts) — biar siswa gak harus ngetik ulang dari nol
      // starter kalau sebelumnya udah lumayan jauh progress-nya pas PC-nya crash/ganti.
      const code1 =
        run.t1.status === "active"
          ? codeCheckpoint?.code1 || (await import("./starters-client.js").then((m) => m.t1StarterClient(run.theme)))
          : "";
      const code2 =
        run.t2.status === "active"
          ? codeCheckpoint?.code2 || (await import("./starters-client.js").then((m) => m.t2StarterClient(run.theme)))
          : "";
      save = {
        v: 1,
        token: tokenInput,
        run,
        code1,
        code2,
        chat: contextualChat(run),
        t3Feedback: [],
      };
      persist();
      render();
    } catch (err) {
      errEl.textContent = (err as Error).message;
    }
  });
  const row = (inner: string) =>
    `<div class="row"><div class="avatar">R</div>${inner}</div>`;

  chatBox.innerHTML = row(`<div class="typing-bubble"><div class="typing-dots"><span></span><span></span><span></span></div></div>`);
  window.setTimeout(() => {
    chatBox.innerHTML = row(
      `<div class="intro-bubble">Selamat datang! 👋 Developer sebelumnya resign mendadak, project-nya nge-gantung. Klien udah booking demo besok jam 9 pagi 😬 lo lanjutin ya, gue pantengin dari sini! Isi dulu identitasmu.</div>`,
    );
    form.style.display = "flex";
  }, 900);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const identity: Identity = {
      name: String(fd.get("name") || ""),
      student: String(fd.get("student") || ""),
      kelas: String(fd.get("kelas") || ""),
    };
    const accessCode = String(fd.get("accessCode") || "");
    try {
      const { token, run } = await call("start", { identity, accessCode });
      save = {
        v: 1,
        token,
        run,
        code1: "",
        code2: "",
        chat: [],
        t3Feedback: [],
      };
      say(
        `Selamat datang, ${identity.name}! 👋 Developer sebelumnya resign mendadak, project-nya nge-gantung. Klien udah booking demo besok jam 9 pagi 😬 lo lanjutin ya, gue pantengin dari sini!`,
      );
      persist();
      render();
    } catch (err) {
      el.querySelector("#landingErr")!.textContent = (err as Error).message;
    }
  });
}

function renderShell(content: HTMLElement) {
  const wrap = document.createElement("div");
  wrap.className = "shell";
  const top = document.createElement("div");
  top.className = "topbar";
  top.innerHTML = `${brandMark()}${progressDots(save!.run)}`;
  wrap.appendChild(top);
  const body = document.createElement("div");
  body.className = "shell-body";
  body.appendChild(renderChat());
  const main = document.createElement("div");
  main.className = "main";
  main.appendChild(content);
  body.appendChild(main);
  wrap.appendChild(body);
  app.appendChild(wrap);
}

function renderChat(): HTMLElement {
  const panel = document.createElement("aside");
  panel.className = "chat";
  panel.innerHTML = `<div class="chat-head">Kak Rini <span class="dot online"></span></div><div class="chat-body" id="chatBody"></div>`;
  const body = panel.querySelector("#chatBody")!;
  for (const m of save!.chat) {
    const bubble = document.createElement("div");
    bubble.className = "bubble " + m.from;
    bubble.textContent = m.text;
    body.appendChild(bubble);
  }
  queueMicrotask(() => (body.scrollTop = body.scrollHeight));
  return panel;
}

function statusLabel(s: string) {
  return s === "done" ? "Done" : s === "active" ? "In Progress" : "To Do";
}

function renderBoard(): HTMLElement {
  const run = save!.run;
  const el = document.createElement("div");
  el.className = "board";
  const cols: Record<string, string[]> = { "To Do": [], "In Progress": [], Done: [] };
  TICKET_META.forEach((t, i) => {
    const st = (run as any)[t.key].status as string;
    cols[statusLabel(st)].push(
      `<div class="ticket-card ${st}"><b>${t.title}</b><div class="w">bobot ${t.weight}</div><div class="s">${statusLabel(st)}${
        (run as any)[t.key].fallback ? " · pakai kerangka cadangan" : ""
      }</div></div>`,
    );
  });
  el.innerHTML = `<h2>Papan Tugas — PT Startup Kesiangan</h2>
    <div class="columns">
      ${Object.entries(cols)
        .map(([name, cards]) => `<div class="col"><h3>${name}</h3>${cards.join("") || '<p class="empty">kosong</p>'}</div>`)
        .join("")}
    </div>`;
  if (run.t1.status === "done" && run.t2.status === "done" && run.t3.status === "done") {
    const btn = document.createElement("button");
    btn.textContent = "Lihat Kode Bukti Hasil";
    btn.className = "primary";
    btn.addEventListener("click", async () => {
      const { receipt, code } = await call("result", { token: save!.token });
      save!.receipt = receipt;
      save!.receiptCode = code;
      say(
        `Beres semua! 🎉 Demo besok jam 9 aman. Ini kode bukti hasil kamu, kirim ke asprak buat diverifikasi ya.`,
      );
      persist();
      render();
    });
    el.appendChild(btn);
  }
  return el;
}

function wrapHarness(html: string, token: string): string {
  const snippet = `<script>(function(){
    var TOKEN = ${JSON.stringify(token)};
    var realFetch = window.fetch.bind(window);
    window.fetch = async function(url, opts){
      if (typeof url === "string" && url.indexOf("/api/mock/items") === 0) {
        var r = await realFetch("/api/run/mock-items", {method:"POST",headers:{"Content-Type":"application/json"},body: JSON.stringify({token: TOKEN})});
        var d = await r.json();
        return new Response(JSON.stringify({items: d.items || []}), {status: r.status, headers:{"Content-Type":"application/json"}});
      }
      if (typeof url === "string" && url.indexOf("/api/mock/favorite") === 0) {
        var id = ""; try { id = JSON.parse((opts && opts.body) || "{}").id; } catch(e){}
        var r2 = await realFetch("/api/run/mock-favorite", {method:"POST",headers:{"Content-Type":"application/json"},body: JSON.stringify({token: TOKEN, id: id})});
        var d2 = await r2.json();
        if (d2.token) { TOKEN = d2.token; parent.postMessage({type:"cots-token", token: d2.token}, "*"); }
        return new Response(JSON.stringify({item: d2.item}), {status: r2.status, headers:{"Content-Type":"application/json"}});
      }
      return realFetch(url, opts);
    };
  })();<\/script>`;
  if (html.includes("<head>")) return html.replace("<head>", "<head>" + snippet);
  return snippet + html;
}

function ticketWorkspace(opts: {
  key: "t1" | "t2";
  title: string;
  context: string;
  rules: string[];
  code: string;
  harness: boolean;
  onSubmit: (code: string) => Promise<void>;
}): HTMLElement {
  const run = save!.run;
  const el = document.createElement("div");
  el.className = "workspace";
  el.innerHTML = `
    <div class="ws-head">
      <h2>${opts.title}</h2>
      <div class="timer" id="timer">--:--</div>
    </div>
    <p class="context">${opts.context}</p>
    <ul class="rules">${opts.rules.map((r) => `<li>${r}</li>`).join("")}</ul>
    <div class="editor-pane">
      <div class="code-box">
        <div class="line-numbers" id="lineNumbers">1</div>
        <textarea id="code" spellcheck="false">${escapeHtml(opts.code)}</textarea>
      </div>
      <iframe id="preview" sandbox="allow-scripts allow-same-origin allow-forms allow-modals"></iframe>
    </div>
    <div class="ws-actions">
      <button id="submitTicket" class="primary">Kirim ke Kak Rini</button>
      <span id="wsErr" class="err"></span>
    </div>`;
  const textarea = el.querySelector<HTMLTextAreaElement>("#code")!;
  const preview = el.querySelector<HTMLIFrameElement>("#preview")!;
  const lineNumbers = el.querySelector<HTMLDivElement>("#lineNumbers")!;
  const updatePreview = () => {
    const raw = textarea.value;
    preview.srcdoc = opts.harness ? wrapHarness(raw, save!.token) : raw;
  };
  const updateLineNumbers = () => {
    const count = textarea.value.split("\n").length;
    let out = "";
    for (let i = 1; i <= count; i++) out += i + "\n";
    lineNumbers.textContent = out;
  };
  textarea.addEventListener("scroll", () => {
    lineNumbers.scrollTop = textarea.scrollTop;
  });
  textarea.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;
    if (e.shiftKey) {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      if (value.slice(lineStart, lineStart + 2) === "  ") {
        textarea.value = value.slice(0, lineStart) + value.slice(lineStart + 2);
        const removed = Math.min(2, start - lineStart);
        textarea.selectionStart = textarea.selectionEnd = Math.max(lineStart, start - removed);
      }
    } else {
      textarea.value = value.slice(0, start) + "  " + value.slice(end);
      textarea.selectionStart = textarea.selectionEnd = start + 2;
    }
    textarea.dispatchEvent(new Event("input"));
  });
  const which = opts.key === "t1" ? "code1" : "code2";
  let checkpointTimer: number | undefined;
  let lastCheckpointed = textarea.value;
  const sendCheckpoint = () => {
    if (textarea.value === lastCheckpointed) return;
    lastCheckpointed = textarea.value;
    call("checkpoint-code", { token: save!.token, which, code: textarea.value }).catch(() => {});
  };
  let debounce: number | undefined;
  textarea.addEventListener("input", () => {
    if (opts.key === "t1") save!.code1 = textarea.value;
    else save!.code2 = textarea.value;
    persist();
    updateLineNumbers();
    window.clearTimeout(debounce);
    debounce = window.setTimeout(updatePreview, 350);
    window.clearTimeout(checkpointTimer);
    checkpointTimer = window.setTimeout(sendCheckpoint, 12000);
  });
  textarea.addEventListener("blur", sendCheckpoint);
  updateLineNumbers();
  updatePreview();

  // Buat Tiket 2, deadline sengaja belum beneran mulai pas kita baru nerima run ini (lihat
  // komentar "ready" di server/api.ts) — nilainya masih 0 sampe kita confirm ke server
  // kalau workspace-nya beneran udah kelihat, baru di situ clock-nya mulai jalan. Ini
  // nyegah jam T2 kepotong waktu grading T1 (JSDOM + cold start) yang gak merata per siswa.
  let deadline = (run as any)[opts.key].deadline as number;
  const timerEl = el.querySelector("#timer")!;
  let autoFired = false;
  const tick = () => {
    if (deadline <= 0) {
      timerEl.textContent = "--:--";
      return;
    }
    const ms = deadline - Date.now();
    if (ms <= 0) {
      timerEl.textContent = "00:00";
      timerEl.classList.add("over");
      if (!autoFired) {
        autoFired = true;
        void doSubmit(true);
      }
      return;
    }
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    timerEl.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    if (ms < 120000) timerEl.classList.add("warn");
  };
  tick();
  const timerHandle = window.setInterval(tick, 1000);
  if (opts.key === "t2" && deadline === 0) {
    void (async () => {
      try {
        const res = await call("ready", { token: save!.token, ticket: "t2" });
        save!.token = res.token;
        save!.run = res.run;
        persist();
        deadline = res.run.t2.deadline;
      } catch {
        // Gagal confirm "ready" (misal network kedip) — server tetep otomatis mulai
        // ngitung deadline abis grace period meski ready gak kepanggil, jadi integritas
        // skor aman; ini cuma estimasi tampilan jaga-jaga biar timer gak nyangkut di --:--.
        deadline = Date.now() + 20 * 60 * 1000;
      }
      tick();
    })();
  }

  async function doSubmit(auto: boolean) {
    window.clearInterval(timerHandle);
    const btn = el.querySelector<HTMLButtonElement>("#submitTicket")!;
    btn.disabled = true;
    btn.textContent = auto ? "Waktu habis, mengirim otomatis..." : "Mengirim...";
    try {
      await opts.onSubmit(textarea.value);
    } catch (err) {
      el.querySelector("#wsErr")!.textContent = (err as Error).message;
      btn.disabled = false;
      btn.textContent = "Kirim ke Kak Rini";
    }
  }
  el.querySelector("#submitTicket")!.addEventListener("click", () => doSubmit(false));
  return el;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

function renderTicket1(): HTMLElement {
  const run = save!.run;
  if (!save!.code1) {
    import("./starters-client.js").then(({ t1StarterClient }) => {
      save!.code1 = t1StarterClient(run.theme);
      persist();
      render();
    });
    return document.createElement("div");
  }
  return ticketWorkspace({
    key: "t1",
    title: "Tiket 1 — Bangun Tampilan (15 menit)",
    context:
      '"Toko online klien belum punya wajah" — Kak Rini minta tampilan dasar dibikin dulu dari data di `items`.',
    rules: [
      "Render data jadi grid kartu Bootstrap: nama, harga format rupiah, badge kategori (5 poin)",
      "Navbar judul tema + input search #searchInput, belum perlu difungsikan (5 poin)",
      "Minimal 1 custom CSS: warna aksen/hover beda dari default Bootstrap (5 poin)",
      "Struktur HTML semantic: nav, main, dan minimal 1 tag semantic lain (5 poin)",
    ],
    code: save!.code1,
    harness: false,
    onSubmit: async (code) => {
      const { run: newRun, token, details, fallback, fallbackCode, timedOut, rawScore, max } = await call(
        "submit1",
        { token: save!.token, html: code },
      );
      save!.token = token;
      save!.run = newRun;
      if (fallback && fallbackCode) {
        save!.code1 = code;
        say(fallbackMessage("Tiket 1", rawScore, max, timedOut));
        save!.code2 = fallbackCode;
      } else if (newRun.t1.score < 15) {
        say(`Tiket 1 kelar, tapi skornya pas-pasan (${newRun.t1.score}/20). Yang penting jalan dulu, kita beresin sisanya pelan-pelan.`);
        save!.code2 = code;
      } else {
        say(`Mantap, Tiket 1 kelar! Skor: ${newRun.t1.score}/20. Si Bootsy dari tim desain udah approve tampilannya 🎨`);
        save!.code2 = code;
      }
      persist();
      render();
    },
  });
}

function renderTicket2(): HTMLElement {
  return ticketWorkspace({
    key: "t2",
    title: "Tiket 2 — Bikin Interaktif (20 menit)",
    context:
      '"Tampilannya masih kaku, klien komplain" — fungsikan search, ganti sumber data jadi fetch ke endpoint mock, dan bikin tombol favorite.',
    rules: [
      "Search/filter real-time dari data di #searchInput (10 poin)",
      "Fetch GET /api/mock/items saat halaman dimuat, render ulang dari respons — bukan array statis (15 poin)",
      "Tombol favorite yang POST ke /api/mock/favorite & update UI sesuai respons (10 poin)",
    ],
    code: save!.code2,
    harness: true,
    onSubmit: async (code) => {
      const { run: newRun, token, fallback, fallbackCode, timedOut, rawScore, max } = await call("submit2", {
        token: save!.token,
        html: code,
      });
      save!.token = token;
      save!.run = newRun;
      if (fallback && fallbackCode) {
        say(fallbackMessage("Tiket 2", rawScore, max, timedOut));
      } else if (newRun.t2.score < 25) {
        say(`Tiket 2 beres, tapi skornya pas-pasan (${newRun.t2.score}/35). Lanjut ke Tiket 3 aja, masih bisa ngejar nilai di sana.`);
      } else {
        say(`Tiket 2 beres! Skor: ${newRun.t2.score}/35. NULL-07 bilang scriptnya oke 🤖`);
      }
      persist();
      render();
    },
  });
}

function renderTicket3(): HTMLElement {
  const run = save!.run;
  const el = document.createElement("div");
  el.className = "workspace quiz";
  el.innerHTML = `<h2>Tiket 3 — Sambungin ke Server (45 poin)</h2>
    <p class="context">"Data di tampilan itu ngambang, belum connect ke server" — Kak Rini mau kamu investigasi kenapa fitur favorite belum nyambung ke Laravel.</p>
    <div id="quizBody"><p>Memuat soal...</p></div>`;
  const body = el.querySelector("#quizBody")!;

  async function loadQuestion() {
    if (run.t3.answers.length >= 6) {
      body.innerHTML = `<p>Semua soal selesai. Balik ke papan tugas buat ambil kode bukti hasil.</p>
        <button id="toBoard" class="primary">Ke Papan Tugas</button>`;
      body.querySelector("#toBoard")!.addEventListener("click", render);
      return;
    }
    const { question, index, total } = (await call("question3", { token: save!.token })) as {
      question: Question;
      index: number;
      total: number;
    };
    renderQuestion(question, index, total);
  }

  function renderQuestion(q: Question, index: number, total: number) {
    if (index === 3) {
      sayLive("Separuh jalan! 💪 Demo besok jam 9 kelihatan aman kalau ritme kamu kayak gini terus. Gas lanjut.");
    }
    let formHtml = "";
    if (q.kind === "single") {
      formHtml = q.options
        .map((o) => `<label class="opt"><input type="radio" name="ans" value="${o.id}" /> ${o.text}</label>`)
        .join("");
    } else if (q.kind === "match") {
      formHtml = q.rows!
        .map(
          (row, i) => `<div class="match-row"><span>${row}</span>
          <select data-row="${i}"><option value="">Pilih...</option>${q.options
            .map((o) => `<option value="${o.id}">${o.text}</option>`)
            .join("")}</select></div>`,
        )
        .join("");
    } else {
      formHtml = `<ol id="orderList" class="order-list">${q.options
        .map((o) => `<li draggable="true" data-id="${o.id}">${o.text}</li>`)
        .join("")}</ol><p class="hint">Drag buat urutin, atau pakai tombol ↑↓.</p>`;
    }
    body.innerHTML = `<p class="qnum">Soal ${index + 1} dari ${total}</p>
      <h3>${q.title}</h3>
      <p>${q.context}</p>
      <p class="instruction">${q.instruction}</p>
      <form id="qForm">${formHtml}
        ${q.kind === "order" ? `<div class="order-controls"><button type="button" id="up">↑</button><button type="button" id="down">↓</button></div>` : ""}
        <button type="submit" class="primary">Jawab</button>
      </form>
      <p class="err" id="qErr"></p>`;

    if (q.kind === "order") {
      setupOrderList(body.querySelector("#orderList")!, body);
    }

    body.querySelector("#qForm")!.addEventListener("submit", async (e) => {
      e.preventDefault();
      let answer: Answer;
      if (q.kind === "single") {
        const checked = body.querySelector<HTMLInputElement>('input[name="ans"]:checked');
        if (!checked) return (body.querySelector("#qErr")!.textContent = "Pilih satu jawaban dulu.");
        answer = checked.value;
      } else if (q.kind === "match") {
        const selects = Array.from(body.querySelectorAll<HTMLSelectElement>("select[data-row]"));
        if (selects.some((s) => !s.value)) return (body.querySelector("#qErr")!.textContent = "Lengkapi semua baris.");
        answer = selects.map((s) => s.value);
      } else {
        answer = Array.from(body.querySelectorAll<HTMLLIElement>("#orderList li")).map((li) => li.dataset.id!);
      }
      try {
        const res = await call("submit3", { token: save!.token, questionId: q.id, answer });
        save!.token = res.token;
        save!.run = res.run;
        save!.t3Feedback.push({ question: q, ratio: res.ratio, expected: res.expected, explanation: res.explanation });
        persist();
        showFeedback(res.ratio, res.explanation);
      } catch (err) {
        body.querySelector("#qErr")!.textContent = (err as Error).message;
      }
    });
  }

  function showFeedback(ratio: number, explanation: string) {
    const cls = ratio === 1 ? "ok" : ratio > 0 ? "partial" : "bad";
    const label = ratio === 1 ? "BENAR" : ratio > 0 ? `SEBAGIAN BENAR (${Math.round(ratio * 100)}%)` : "BELUM TEPAT";
    body.innerHTML = `<div class="feedback ${cls}">
      <span class="stamp-label">${label}</span>
      <p>${explanation}</p>
      <button id="next" class="primary">Lanjut</button>
    </div>`;
    body.querySelector("#next")!.addEventListener("click", () => {
      void loadQuestion();
    });
  }

  void loadQuestion();
  return el;
}

function setupOrderList(list: Element, scope: Element) {
  let dragEl: HTMLElement | null = null;
  list.querySelectorAll<HTMLLIElement>("li").forEach((li) => {
    li.addEventListener("dragstart", () => (dragEl = li));
    li.addEventListener("dragover", (e) => e.preventDefault());
    li.addEventListener("drop", (e) => {
      e.preventDefault();
      if (!dragEl || dragEl === li) return;
      const items = Array.from(list.children);
      const from = items.indexOf(dragEl);
      const to = items.indexOf(li);
      if (from < to) li.after(dragEl);
      else li.before(dragEl);
    });
  });
  let selected: HTMLLIElement | null = list.querySelector("li");
  list.querySelectorAll<HTMLLIElement>("li").forEach((li) =>
    li.addEventListener("click", () => {
      list.querySelectorAll("li").forEach((x) => x.classList.remove("sel"));
      li.classList.add("sel");
      selected = li;
    }),
  );
  scope.querySelector("#up")?.addEventListener("click", () => {
    if (selected?.previousElementSibling) selected.previousElementSibling.before(selected);
  });
  scope.querySelector("#down")?.addEventListener("click", () => {
    if (selected?.nextElementSibling) selected.nextElementSibling.after(selected);
  });
}

function closingLine(name: string, total: number): string {
  if (total >= 85) {
    return `Kerja bagus, ${name}! Demo besok jam 9 pasti mulus berkat kamu — gue tinggal nyeduh kopi sambil mantengin klien manggut-manggut 🎉`;
  }
  if (total >= 60) {
    return `Beres, ${name}! Demo besok jam 9 masih aman, meski ada beberapa PR kecil yang bakal gue beresin sebelum klien login. Makasih udah nolong hari ini 🙏`;
  }
  return `Oke, ${name}, ini yang bisa kekejar hari ini. Demo besok jam 9 mungkin agak deg-degan, tapi at least project-nya udah gak ngegantung total kayak pas lo dateng tadi. Progress tetap progress 💪`;
}

function renderReceipt(run: Run, receipt: Receipt, code: string): HTMLElement {
  const el = document.createElement("div");
  el.className = "workspace receipt";
  const previewCode = save?.code2 ? wrapHarness(save.code2, save.token) : "";
  el.innerHTML = `<h2>Kode Bukti Hasil</h2>
    <p>${closingLine(receipt.identity.name, receipt.total)}</p>
    <table class="score-table">
      <tr><td>Tiket 1 — Bangun Tampilan</td><td>${receipt.t1Score}/20</td></tr>
      <tr><td>Tiket 2 — Bikin Interaktif</td><td>${receipt.t2Score}/35</td></tr>
      <tr><td>Tiket 3 — Sambungin ke Server</td><td>${receipt.t3Score}/45</td></tr>
      <tr class="total"><td>Total</td><td>${receipt.total}/100</td></tr>
    </table>
    ${
      previewCode
        ? `<label>Ini yang kamu bangun di Tiket 2</label>
           <iframe id="receiptPreview" class="receipt-preview" sandbox="allow-scripts allow-same-origin allow-forms"></iframe>`
        : ""
    }
    <label>Kode bukti hasil (kirim ke asprak)</label>
    <textarea readonly class="receipt-code">${code}</textarea>
    <button id="copyCode">Salin Kode</button>
    <hr/>
    <h3>Verifikasi kode (buat asprak)</h3>
    <textarea id="verifyInput" placeholder="Tempel kode bukti hasil di sini..."></textarea>
    <button id="verifyBtn">Verifikasi</button>
    <pre id="verifyResult"></pre>`;
  el.querySelector("#copyCode")!.addEventListener("click", () => {
    navigator.clipboard.writeText(code);
  });
  const previewFrame = el.querySelector<HTMLIFrameElement>("#receiptPreview");
  if (previewFrame) previewFrame.srcdoc = previewCode;
  el.querySelector("#verifyBtn")!.addEventListener("click", async () => {
    const input = el.querySelector<HTMLTextAreaElement>("#verifyInput")!.value.trim();
    const out = el.querySelector("#verifyResult")!;
    try {
      const data = await call("verify", { code: input });
      out.textContent = JSON.stringify(data.receipt, null, 2);
    } catch (err) {
      out.textContent = (err as Error).message;
    }
  });
  return el;
}

window.addEventListener("message", (e) => {
  if (e.data?.type === "cots-token" && save) {
    save.token = e.data.token;
    persist();
  }
});

render();
