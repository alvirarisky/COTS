// Penyimpanan kecil buat dua pengaman integritas nilai:
//  1) satu NIM cuma boleh punya satu run yang belum "done" — nyegah bikin banyak run buat
//     nyoba-nyoba terus nyerahin hasil terbaik ke asprak.
//  2) nyegah token lama (revision lebih rendah dari yang terakhir diproses) dipakai ulang
//     buat reset/geser deadline tiket berikutnya.
//
// PENTING buat yang nge-deploy: kalau UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN
// gak di-set, modul ini jatuh ke in-memory Map per-proses. Itu CUKUP buat dev lokal
// (satu proses node yang hidup terus), TAPI TIDAK CUKUP di Vercel serverless produksi:
// tiap invocation bisa kena instance yang beda, jadi in-memory gak ke-share, dan kedua
// pengaman di atas jadi gak reliable lintas instance. Sebelum dipakai beneran buat ujian
// 100+ praktikan, WAJIB set kredensial Upstash (gratis tier cukup) di env Vercel.

type NimRecord = { runId: string; status: "active" | "done"; startedAt: number; expiresAt: number };

const TTL_SECONDS = 8 * 86400; // sedikit lebih lama dari expiresAt run (7 hari)

// Integrasi Upstash lewat Vercel Marketplace nyuntik nama env var KV_REST_API_URL /
// KV_REST_API_TOKEN (bukan UPSTASH_REDIS_REST_URL/TOKEN) — dukung dua-duanya biar jalan
// baik lewat Marketplace (produksi) maupun kredensial Upstash manual (dev lokal/setup lama).
const upstashUrl = () => process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const upstashToken = () => process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const hasUpstash = () => !!upstashUrl() && !!upstashToken();

let warnedNoStore = false;
function warnOnce() {
  if (warnedNoStore) return;
  warnedNoStore = true;
  console.warn(
    "[store] UPSTASH_REDIS_REST_URL/TOKEN belum di-set — pakai in-memory fallback. " +
      "Ini TIDAK aman buat produksi multi-instance (Vercel). Set kredensial Upstash sebelum hari-H.",
  );
}

async function upstashCommand(command: unknown[]): Promise<any> {
  const res = await fetch(upstashUrl()!, {
    method: "POST",
    headers: { Authorization: `Bearer ${upstashToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw Error(`Upstash error: ${res.status}`);
  const data = (await res.json()) as { result: unknown };
  return data.result;
}

const memNim = new Map<string, NimRecord>();
const memRevision = new Map<string, number>();

export async function getNimRecord(student: string): Promise<NimRecord | null> {
  const key = `cots:nim:${student}`;
  if (hasUpstash()) {
    const raw = await upstashCommand(["GET", key]);
    return raw ? (JSON.parse(raw as string) as NimRecord) : null;
  }
  warnOnce();
  return memNim.get(key) ?? null;
}

export async function setNimRecord(student: string, record: NimRecord): Promise<void> {
  const key = `cots:nim:${student}`;
  if (hasUpstash()) {
    await upstashCommand(["SET", key, JSON.stringify(record), "EX", String(TTL_SECONDS)]);
    return;
  }
  warnOnce();
  memNim.set(key, record);
}

// Safety valve buat asprak: kalau praktikan ke-lock out (NIM ketandain "active"/"done"
// tapi token aslinya ilang), asprak bisa bersihin record ini lewat action "admin-reset"
// (lihat server/api.ts) biar NIM itu bisa `start` dari nol lagi.
export async function clearNimRecord(student: string): Promise<void> {
  const key = `cots:nim:${student}`;
  if (hasUpstash()) {
    await upstashCommand(["DEL", key]);
    return;
  }
  warnOnce();
  memNim.delete(key);
  await clearLatestToken(student);
}

// Checkpoint token terbaru per-NIM. Ini BUKAN pengganti localStorage (kode di editor
// tetep cuma hidup di browser siswa), tapi kalau PC lab restart/crash/ganti, asprak masih
// punya jalan nolongin lewat action "admin-recover": token terbaru (yang ngebawa skor &
// status run) bisa diambilin lagi tanpa siswa harus sempet nyalin-nyimpen token sendiri.
const memToken = new Map<string, string>();

export async function setLatestToken(student: string, token: string): Promise<void> {
  const key = `cots:token:${student}`;
  if (hasUpstash()) {
    await upstashCommand(["SET", key, token, "EX", String(TTL_SECONDS)]);
    return;
  }
  warnOnce();
  memToken.set(key, token);
}

export async function getLatestToken(student: string): Promise<string | null> {
  const key = `cots:token:${student}`;
  if (hasUpstash()) {
    const raw = await upstashCommand(["GET", key]);
    return (raw as string | null) ?? null;
  }
  warnOnce();
  return memToken.get(key) ?? null;
}

export async function clearLatestToken(student: string): Promise<void> {
  const key = `cots:token:${student}`;
  if (hasUpstash()) {
    await upstashCommand(["DEL", key]);
    return;
  }
  warnOnce();
  memToken.delete(key);
}

// Checkpoint periodik buat kode yang LAGI DIKETIK di textarea (code1/code2) — beda dari
// setLatestToken di atas, yang cuma nyimpen skor/status run. Token checkpoint doang gak
// nolongin kalau PC crash pas siswa lagi di tengah ngetik kode yang belum di-submit; field
// ini yang isi gap itu. Client nge-debounce pemanggilannya (gak tiap keystroke) — lihat
// src/main.ts.
const memCode = new Map<string, string>();

export async function setCodeCheckpoint(
  student: string,
  which: "code1" | "code2",
  code: string,
): Promise<void> {
  const key = `cots:code:${which}:${student}`;
  if (hasUpstash()) {
    await upstashCommand(["SET", key, code, "EX", String(TTL_SECONDS)]);
    return;
  }
  warnOnce();
  memCode.set(key, code);
}

export async function getCodeCheckpoint(student: string, which: "code1" | "code2"): Promise<string | null> {
  const key = `cots:code:${which}:${student}`;
  if (hasUpstash()) {
    const raw = await upstashCommand(["GET", key]);
    return (raw as string | null) ?? null;
  }
  warnOnce();
  return memCode.get(key) ?? null;
}

export async function getRunRevision(runId: string): Promise<number | null> {
  const key = `cots:rev:${runId}`;
  if (hasUpstash()) {
    const raw = await upstashCommand(["GET", key]);
    return raw == null ? null : Number(raw);
  }
  warnOnce();
  return memRevision.get(key) ?? null;
}

export async function setRunRevision(runId: string, revision: number): Promise<void> {
  const key = `cots:rev:${runId}`;
  if (hasUpstash()) {
    await upstashCommand(["SET", key, String(revision), "EX", String(TTL_SECONDS)]);
    return;
  }
  warnOnce();
  memRevision.set(key, revision);
}
