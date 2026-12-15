import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import type { Identity, Run, Receipt, Answer } from "../shared/types.js";
import { assignTheme } from "./themes.js";
import { publicQuestion, explanationFor, grade, selectQuestions, TICKET3_PER_RUN } from "./questions.js";
import { gradeT1, gradeT2 } from "./grading.js";
import { t1Fallback, t2Fallback } from "./starters.js";
import {
  getNimRecord,
  setNimRecord,
  clearNimRecord,
  getRunRevision,
  setRunRevision,
  setLatestToken,
  getLatestToken,
  setCodeCheckpoint,
  getCodeCheckpoint,
} from "./store.js";

const MIN = 60000;
const T1_MS = 15 * MIN;
const T2_MS = 20 * MIN;
const T3_MS = 25 * MIN;
const RUN_TTL_MS = 7 * 86400000;
// Batas toleransi antara "server selesai grading tiket sebelumnya" dan "client confirm
// workspace tiket berikutnya beneran kelihat" (action "ready"). Kalau client gak kunjung
// manggil ready dalam waktu ini, deadline tetap otomatis mulai jalan (anti-exploit: client
// gak bisa nahan ready buat nunda mulainya timer selamanya).
const READY_GRACE_MS = 10 * 1000;

const secret = () => {
  const s = process.env.RUN_SIGNING_SECRET;
  if (!s || s.length < 32) throw Error("Server belum dikonfigurasi.");
  return s;
};

export function sign(value: unknown) {
  const data = Buffer.from(JSON.stringify(value)).toString("base64url");
  return data + "." + createHmac("sha256", secret()).update(data).digest("base64url");
}

export function unseal(token: unknown): any {
  if (typeof token !== "string" || token.length > 20000) throw Error("Kode tidak valid.");
  const [data, sig, ...extra] = token.split(".");
  const expected = createHmac("sha256", secret()).update(data ?? "").digest();
  const actual = Buffer.from(sig ?? "", "base64url");
  if (extra.length || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw Error("Kode berubah atau tidak valid.");
  return JSON.parse(Buffer.from(data, "base64url").toString());
}

function identity(value: any): Identity {
  const get = (key: string, max: number) => {
    const s = typeof value?.[key] === "string" ? value[key].trim() : "";
    if (!s || s.length > max) throw Error("Isi nama, NIM, dan kelas dengan benar.");
    return s;
  };
  return { name: get("name", 80), student: get("student", 40), kelas: get("kelas", 40) };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

// Kode akses dari asprak sebelum `start` valid — WAJIB di-set sebelum dipakai buat
// ujian beneran (lihat .env.example). Tanpa ACCESS_CODE di env, start ditolak sama
// sekali daripada diam-diam kebuka buat siapa aja yang nemu URL deploy-nya.
function checkAccessCode(body: any): void {
  const expected = process.env.ACCESS_CODE;
  if (!expected) throw Error("Server belum dikasih kode akses (ACCESS_CODE belum di-set asprak).");
  const given = typeof body?.accessCode === "string" ? body.accessCode.trim() : "";
  if (!given || !timingSafeStringEqual(given, expected))
    throw Error("Kode akses salah. Minta kode akses ke asprak/pengawas.");
}

// Jendela waktu ujian, opsional per kelas lewat EXAM_WINDOWS (JSON: {"TI-1A":{"start":"...","end":"..."}}),
// atau global lewat EXAM_START/EXAM_END. Kalau gak di-set sama sekali, gak ada pembatasan waktu
// (supaya dev lokal gampang) — tapi WAJIB di-set salah satunya sebelum hari-H.
function checkExamWindow(kelas: string): void {
  const now = Date.now();
  let windowFor: { start?: string; end?: string } | undefined;
  const raw = process.env.EXAM_WINDOWS;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, { start?: string; end?: string }>;
      windowFor = parsed[kelas];
    } catch {
      throw Error("Server salah konfigurasi EXAM_WINDOWS.");
    }
  }
  if (!windowFor && (process.env.EXAM_START || process.env.EXAM_END)) {
    windowFor = { start: process.env.EXAM_START, end: process.env.EXAM_END };
  }
  if (!windowFor) return;
  if (windowFor.start && now < Date.parse(windowFor.start))
    throw Error("Sesi ujian buat kelasmu belum dibuka.");
  if (windowFor.end && now > Date.parse(windowFor.end))
    throw Error("Sesi ujian buat kelasmu udah ditutup.");
}

export function runOf(token: unknown): Run {
  const r = unseal(token) as Run;
  if (
    r.v !== 1 ||
    !r.id ||
    !r.identity ||
    !r.theme ||
    !r.t1 ||
    !r.t2 ||
    !r.t3 ||
    r.expiresAt < Date.now()
  )
    throw Error("Sesi kedaluwarsa atau tidak valid.");
  return r;
}

// Nyegah token lama (yang revision-nya lebih rendah dari revision terakhir yang udah
// pernah diproses server) dipakai ulang buat reset/geser deadline atau nyoba-nyoba
// submission berkali-kali dalam window yang sama.
async function guardRevision(run: Run): Promise<void> {
  const seen = await getRunRevision(run.id);
  if (seen !== null && run.revision < seen) {
    throw Error(
      "Token ini udah ketinggalan — progress kamu udah lanjut lebih jauh dari titik ini (mungkin di tab/device lain). Muat ulang halaman.",
    );
  }
}
async function commitRevision(run: Run): Promise<void> {
  await setRunRevision(run.id, run.revision);
  // Checkpoint token terbaru biar ada jalur pulih (lewat admin-recover) kalau PC siswa
  // crash/restart dan localStorage-nya ilang sebelum sempet nyalin token.
  await setLatestToken(run.identity.student, sign(run));
}

function cap(score: number, max: number) {
  return Math.min(score, Math.round(max * 0.3));
}

// deadline > 0 berarti clock-nya udah beneran mulai (lewat action "ready", atau grace
// period abis). Kalau masih 0, hitung deadline "seandainya grace abis" tanpa nunggu client
// ready — ini yang nutup celah "client nahan ready" sekaligus tetep gak numpuk waktu
// server-processing ke jatah siswa kalau ready dipanggil cepet.
function effectiveDeadline(t: { deadline: number; activatedAt: number }, durationMs: number): number {
  if (t.deadline > 0) return t.deadline;
  return t.activatedAt + READY_GRACE_MS + durationMs;
}

export async function handle(action: string, body: any): Promise<any> {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw Error("Request tidak valid.");

  if (action === "start") {
    checkAccessCode(body);
    const id = identity(body.identity);
    checkExamWindow(id.kelas);

    const existing = await getNimRecord(id.student);
    const now0 = Date.now();
    if (existing && existing.expiresAt > now0) {
      if (existing.status === "done")
        throw Error("NIM ini udah pernah menyelesaikan sesi COTS. Satu NIM cuma boleh satu sesi.");
      throw Error(
        "NIM ini masih punya sesi yang belum selesai. Kalau itu kamu, pakai 'Udah pernah mulai? Masukin token' di halaman depan dengan token lama kamu. Kalau tokennya hilang, minta asprak reset lewat admin.",
      );
    }

    const now = Date.now();
    const runId = randomUUID();
    const theme = assignTheme(runId);
    const questionIds = selectQuestions(runId);
    const run: Run = {
      v: 1,
      id: runId,
      identity: id,
      theme,
      startedAt: now,
      expiresAt: now + RUN_TTL_MS,
      revision: 0,
      t1: { status: "active", fallback: false, score: 0, deadline: now + T1_MS },
      t2: { status: "todo", fallback: false, score: 0, deadline: 0, activatedAt: 0, favorites: [] },
      t3: { status: "todo", fallback: false, answers: [], questionIds, deadline: 0, activatedAt: 0 },
    };
    await setNimRecord(id.student, { runId, status: "active", startedAt: now, expiresAt: run.expiresAt });
    await setRunRevision(run.id, 0);
    const token = sign(run);
    await setLatestToken(id.student, token);
    return { token, run };
  }

  if (action === "admin-reset") {
    const adminCode = process.env.ADMIN_CODE;
    if (!adminCode) throw Error("ADMIN_CODE belum di-set di server.");
    const given = typeof body.adminCode === "string" ? body.adminCode.trim() : "";
    if (!given || !timingSafeStringEqual(given, adminCode)) throw Error("Kode admin salah.");
    const student = typeof body.student === "string" ? body.student.trim() : "";
    if (!student) throw Error("NIM wajib diisi.");
    await clearNimRecord(student);
    return { ok: true };
  }

  // Safety valve kedua buat asprak: kalau PC lab yang dipakai siswa crash/restart sebelum
  // token sempet disalin, token terakhir yang udah di-checkpoint (lewat commitRevision)
  // masih bisa diambil lagi di sini — TANPA siswa perlu nyalin token sendiri sebelumnya.
  // Sengaja digerbangin ADMIN_CODE (bukan self-service), biar NIM orang lain gak bisa
  // ditebak-tebak buat nyuri token/progress siswa lain.
  if (action === "admin-recover") {
    const adminCode = process.env.ADMIN_CODE;
    if (!adminCode) throw Error("ADMIN_CODE belum di-set di server.");
    const given = typeof body.adminCode === "string" ? body.adminCode.trim() : "";
    if (!given || !timingSafeStringEqual(given, adminCode)) throw Error("Kode admin salah.");
    const student = typeof body.student === "string" ? body.student.trim() : "";
    if (!student) throw Error("NIM wajib diisi.");
    const token = await getLatestToken(student);
    if (!token) throw Error("Gak ada checkpoint token buat NIM ini.");
    const run = runOf(token);
    const [code1, code2] = await Promise.all([
      getCodeCheckpoint(student, "code1"),
      getCodeCheckpoint(student, "code2"),
    ]);
    return { token, run, codeCheckpoint: { code1, code2 } };
  }

  if (action === "verify") {
    const value = unseal(body.code);
    if (value.kind !== "receipt" || value.receipt?.v !== 1) throw Error("Ini bukan kode bukti hasil.");
    return { receipt: value.receipt as Receipt, valid: true };
  }

  const run = runOf(body.token);

  if (action === "resume") {
    const [code1, code2] = await Promise.all([
      getCodeCheckpoint(run.identity.student, "code1"),
      getCodeCheckpoint(run.identity.student, "code2"),
    ]);
    return { run, codeCheckpoint: { code1, code2 } };
  }

  // Checkpoint kode yang lagi diketik (bukan hasil submit) — murni buat jalur pulih kalau
  // PC crash di tengah ngetik. SENGAJA gak lewat guardRevision/commitRevision: ini gak
  // ngubah state run/skor sama sekali, cuma nyimpen salinan teks terakhir.
  if (action === "checkpoint-code") {
    const which = body.which === "code2" ? "code2" : body.which === "code1" ? "code1" : null;
    if (!which) throw Error("Target checkpoint tidak valid.");
    const code = typeof body.code === "string" ? body.code.slice(0, 80000) : "";
    await setCodeCheckpoint(run.identity.student, which, code);
    return { ok: true };
  }

  if (action === "ready") {
    await guardRevision(run);
    const ticket = body.ticket === "t3" ? "t3" : body.ticket === "t2" ? "t2" : null;
    if (!ticket) throw Error("Ticket tidak valid.");
    const state = run[ticket];
    if (state.status !== "active") throw Error(`Tiket ${ticket === "t2" ? 2 : 3} belum aktif.`);
    if (state.deadline === 0) {
      state.deadline = Date.now() + (ticket === "t2" ? T2_MS : T3_MS);
    }
    run.revision++;
    await commitRevision(run);
    return { token: sign(run), run };
  }

  if (action === "mock-items") {
    const favorites = new Set(run.t2.favorites);
    return {
      items: run.theme.items.map((it) => ({ ...it, favorite: favorites.has(it.id) })),
    };
  }

  if (action === "mock-favorite") {
    await guardRevision(run);
    const id = typeof body.id === "string" ? body.id : "";
    const item = run.theme.items.find((it) => it.id === id);
    if (!item) throw Error("Produk tidak ditemukan.");
    const favorites = new Set(run.t2.favorites);
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    run.t2.favorites = Array.from(favorites);
    run.revision++;
    await commitRevision(run);
    return { token: sign(run), run, item: { ...item, favorite: favorites.has(id) } };
  }

  if (action === "submit1") {
    await guardRevision(run);
    if (run.t1.status === "done") throw Error("Tiket 1 sudah selesai.");
    const html = typeof body.html === "string" ? body.html.slice(0, 60000) : "";
    const { score, max, details, timedOut } = await gradeT1(html, run.theme);
    const timeUp = Date.now() > run.t1.deadline;
    const fallback = timedOut || (timeUp && score < max * 0.5);
    run.t1 = {
      status: "done",
      fallback,
      score: fallback ? cap(score, max) : score,
      deadline: run.t1.deadline,
    };
    const now = Date.now();
    run.t2.status = "active";
    // Deadline SENGAJA belum di-set di sini (biarin 0) — baru mulai jalan pas client
    // confirm lewat action "ready" (atau grace period abis), bukan pas server kelar
    // grading Tiket 1 (yang durasinya ikut kepotong JSDOM + cold start, gak merata).
    run.t2.deadline = 0;
    run.t2.activatedAt = now;
    run.revision++;
    await commitRevision(run);
    return {
      token: sign(run),
      run,
      details,
      fallback,
      timedOut,
      rawScore: score,
      max,
      fallbackCode: fallback ? t1Fallback(run.theme) : undefined,
    };
  }

  if (action === "submit2") {
    await guardRevision(run);
    if (run.t2.status !== "active") throw Error("Tiket 2 belum aktif atau sudah selesai.");
    const html = typeof body.html === "string" ? body.html.slice(0, 80000) : "";
    const { score, max, details, timedOut } = await gradeT2(html, run.theme);
    const timeUp = Date.now() > effectiveDeadline(run.t2, T2_MS);
    const fallback = timedOut || (timeUp && score < max * 0.5);
    run.t2 = {
      ...run.t2,
      status: "done",
      fallback,
      score: fallback ? cap(score, max) : score,
    };
    const now = Date.now();
    run.t3.status = "active";
    // Sama kayak t2: deadline t3 belum di-set, nunggu "ready" atau grace period.
    run.t3.deadline = 0;
    run.t3.activatedAt = now;
    run.revision++;
    await commitRevision(run);
    return {
      token: sign(run),
      run,
      details,
      fallback,
      timedOut,
      rawScore: score,
      max,
      fallbackCode: fallback ? t2Fallback(run.theme) : undefined,
    };
  }

  if (action === "question3") {
    if (run.t3.status !== "active") throw Error("Tiket 3 belum aktif.");
    if (run.t3.answers.length >= TICKET3_PER_RUN) throw Error("Semua soal sudah selesai.");
    return {
      question: publicQuestion(run.t3.questionIds, run.t3.answers.length),
      index: run.t3.answers.length,
      total: TICKET3_PER_RUN,
    };
  }

  if (action === "submit3") {
    await guardRevision(run);
    if (run.t3.status !== "active") throw Error("Tiket 3 belum aktif.");
    const i = run.t3.answers.length;
    if (i >= TICKET3_PER_RUN) throw Error("Semua soal sudah selesai.");
    const qId = run.t3.questionIds[i];
    if (body.questionId !== qId) throw Error("Urutan soal berubah. Muat ulang soal.");
    const q = publicQuestion(run.t3.questionIds, i);
    const answer = body.answer as Answer;
    if (q.kind === "single") {
      if (typeof answer !== "string" || !q.options.some((o) => o.id === answer))
        throw Error("Pilih satu jawaban.");
    } else {
      const size = q.kind === "order" ? q.options.length : q.rows!.length;
      if (
        !Array.isArray(answer) ||
        answer.length !== size ||
        answer.some((a) => typeof a !== "string" || !q.options.some((o) => o.id === a)) ||
        (q.kind === "order" && new Set(answer).size !== size)
      )
        throw Error("Lengkapi semua bagian jawaban.");
    }
    const ratio = grade(run.t3.questionIds, i, answer);
    run.t3.answers.push(ratio);
    run.revision++;
    if (run.t3.answers.length === TICKET3_PER_RUN) run.t3.status = "done";
    await commitRevision(run);
    const { expected, explanation } = explanationFor(run.t3.questionIds, i);
    return {
      token: sign(run),
      run,
      ratio,
      correct: ratio === 1,
      expected,
      explanation,
    };
  }

  if (action === "result") {
    if (run.t1.status !== "done" || run.t2.status !== "done")
      throw Error("Selesaikan Tiket 1 dan Tiket 2 dahulu.");
    if (run.t3.status !== "done") throw Error("Selesaikan Tiket 3 dahulu.");
    const t3Ratio = run.t3.answers.reduce((a, b) => a + b, 0) / TICKET3_PER_RUN;
    const t3Score = Math.round(t3Ratio * 45);
    const receipt: Receipt = {
      v: 1,
      id: run.id,
      identity: run.identity,
      theme: run.theme.label,
      t1Score: run.t1.score,
      t2Score: run.t2.score,
      t3Score,
      total: run.t1.score + run.t2.score + t3Score,
      startedAt: run.startedAt,
      finishedAt: Date.now(),
    };
    await setNimRecord(run.identity.student, {
      runId: run.id,
      status: "done",
      startedAt: run.startedAt,
      expiresAt: run.expiresAt,
    });
    return { receipt, code: sign({ kind: "receipt", receipt }) };
  }

  throw Error("Operasi tidak ditemukan.");
}

export function endpoint(action: string) {
  return async (req: any, res: any) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") return res.status(405).json({ error: "Gunakan POST." });
    try {
      if (JSON.stringify(req.body ?? {}).length > 90000)
        return res.status(413).json({ error: "Request terlalu besar." });
      return res.status(200).json(await handle(action, req.body));
    } catch (e) {
      return res.status(400).json({ error: e instanceof Error ? e.message : "Request gagal." });
    }
  };
}

export function endpointDynamic() {
  return async (req: any, res: any) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") return res.status(405).json({ error: "Gunakan POST." });
    const action = typeof req.query?.action === "string" ? req.query.action : "";
    try {
      if (JSON.stringify(req.body ?? {}).length > 90000)
        return res.status(413).json({ error: "Request terlalu besar." });
      return res.status(200).json(await handle(action, req.body));
    } catch (e) {
      return res.status(400).json({ error: e instanceof Error ? e.message : "Request gagal." });
    }
  };
}
