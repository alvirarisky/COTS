import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import type { Identity, Run, Receipt, Answer } from "../shared/types.js";
import { assignTheme } from "./themes.js";
import { publicQuestion, questions, grade, TICKET3_TOTAL } from "./questions.js";
import { gradeT1, gradeT2 } from "./grading.js";
import { t1Fallback, t2Fallback } from "./starters.js";

const MIN = 60000;
const T1_MS = 15 * MIN;
const T2_MS = 20 * MIN;
const T3_MS = 25 * MIN;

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

function cap(score: number, max: number) {
  return Math.min(score, Math.round(max * 0.3));
}

export async function handle(action: string, body: any): Promise<any> {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw Error("Request tidak valid.");

  if (action === "start") {
    const now = Date.now();
    const id = randomUUID();
    const theme = assignTheme(id);
    const run: Run = {
      v: 1,
      id,
      identity: identity(body.identity),
      theme,
      startedAt: now,
      expiresAt: now + 7 * 86400000,
      revision: 0,
      t1: { status: "active", fallback: false, score: 0, deadline: now + T1_MS },
      t2: { status: "todo", fallback: false, score: 0, deadline: 0, favorites: [] },
      t3: { status: "todo", fallback: false, answers: [], deadline: 0 },
    };
    return { token: sign(run), run };
  }

  if (action === "verify") {
    const value = unseal(body.code);
    if (value.kind !== "receipt" || value.receipt?.v !== 1) throw Error("Ini bukan kode bukti hasil.");
    return { receipt: value.receipt as Receipt, valid: true };
  }

  const run = runOf(body.token);

  if (action === "resume") return { run };

  if (action === "mock-items") {
    const favorites = new Set(run.t2.favorites);
    return {
      items: run.theme.items.map((it) => ({ ...it, favorite: favorites.has(it.id) })),
    };
  }

  if (action === "mock-favorite") {
    const id = typeof body.id === "string" ? body.id : "";
    const item = run.theme.items.find((it) => it.id === id);
    if (!item) throw Error("Produk tidak ditemukan.");
    const favorites = new Set(run.t2.favorites);
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    run.t2.favorites = Array.from(favorites);
    run.revision++;
    return { token: sign(run), run, item: { ...item, favorite: favorites.has(id) } };
  }

  if (action === "submit1") {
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
    run.t2.deadline = now + T2_MS;
    run.revision++;
    return {
      token: sign(run),
      run,
      details,
      fallback,
      fallbackCode: fallback ? t1Fallback(run.theme) : undefined,
    };
  }

  if (action === "submit2") {
    if (run.t2.status !== "active") throw Error("Tiket 2 belum aktif atau sudah selesai.");
    const html = typeof body.html === "string" ? body.html.slice(0, 80000) : "";
    const { score, max, details, timedOut } = await gradeT2(html, run.theme);
    const timeUp = Date.now() > run.t2.deadline;
    const fallback = timedOut || (timeUp && score < max * 0.5);
    run.t2 = {
      ...run.t2,
      status: "done",
      fallback,
      score: fallback ? cap(score, max) : score,
    };
    const now = Date.now();
    run.t3.status = "active";
    run.t3.deadline = now + T3_MS;
    run.revision++;
    return {
      token: sign(run),
      run,
      details,
      fallback,
      fallbackCode: fallback ? t2Fallback(run.theme) : undefined,
    };
  }

  if (action === "question3") {
    if (run.t3.status !== "active") throw Error("Tiket 3 belum aktif.");
    if (run.t3.answers.length >= TICKET3_TOTAL) throw Error("Semua soal sudah selesai.");
    return { question: publicQuestion(run.t3.answers.length), index: run.t3.answers.length, total: TICKET3_TOTAL };
  }

  if (action === "submit3") {
    if (run.t3.status !== "active") throw Error("Tiket 3 belum aktif.");
    const i = run.t3.answers.length;
    if (i >= TICKET3_TOTAL) throw Error("Semua soal sudah selesai.");
    if (body.questionId !== questions[i].id) throw Error("Urutan soal berubah. Muat ulang soal.");
    const answer = body.answer as Answer;
    const q = questions[i];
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
    const correct = grade(i, answer);
    run.t3.answers.push(correct);
    run.revision++;
    if (run.t3.answers.length === TICKET3_TOTAL) run.t3.status = "done";
    return {
      token: sign(run),
      run,
      correct,
      expected: q.expected,
      explanation: q.explanation,
    };
  }

  if (action === "result") {
    if (run.t1.status !== "done" || run.t2.status !== "done")
      throw Error("Selesaikan Tiket 1 dan Tiket 2 dahulu.");
    if (run.t3.status !== "done") throw Error("Selesaikan Tiket 3 dahulu.");
    const t3Score = Math.round((run.t3.answers.filter(Boolean).length / TICKET3_TOTAL) * 45);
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
