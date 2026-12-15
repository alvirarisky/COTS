# COTS — Hari Pertama Magang di PT Startup Kesiangan

## Sebelum hari-H (wajib)

Set env var berikut di **Vercel project settings** (bukan cuma `.env` lokal), untuk
environment Production (dan Preview kalau mau tes lagi sebelum hari-H):

- `RUN_SIGNING_SECRET` — hex 64 karakter acak, generate baru, jangan pakai nilai lama manapun yang pernah ke-commit.
- `ACCESS_CODE` — kode akses yang dibagikan asprak/pengawas ke peserta pas sesi mulai.
- `ADMIN_CODE` — kode admin buat asprak (dipakai action `admin-reset` dan `admin-recover`). Jangan dibagikan ke peserta.
- `UPSTASH_REDIS_REST_URL` / `KV_REST_API_URL` dan pasangan token-nya — otomatis ke-set kalau connect database "Upstash for Redis" lewat Vercel Marketplace (Storage tab di project). **Wajib** ada sebelum dipakai 100+ peserta — tanpa ini, NIM-dedup / revision-replay-guard / token-checkpoint jatuh ke in-memory per-instance yang TIDAK konsisten di Vercel serverless multi-instance.
- (opsional) `EXAM_WINDOWS` atau `EXAM_START`/`EXAM_END` — batasi window waktu ujian per kelas kalau mau.

Deployment di-smoke-test lewat `npx vercel deploy` (preview) + beberapa run paralel (NIM
beda-beda) buat mastiin NIM-dedup, revision-replay-guard, token-checkpoint, dan
`admin-recover` konsisten lintas request/instance — bukan cuma lintas reload di satu
browser. Semua action (`start`, `submit1/2/3`, `question3`, `mock-items`, `mock-favorite`,
`resume`, `ready`, `checkpoint-code`, `admin-reset`, `admin-recover`, `verify`) lewat satu
serverless function dynamic route `api/run/[action].ts` (bukan satu file per action) —
supaya action baru gak pernah ketinggalan gak punya route (pernah kejadian pas
`admin-reset`/`admin-recover` lupa dikasih file sendiri, dan juga biar gak nabrak limit 12
Serverless Functions di Vercel Hobby plan).

## Known follow-up (Tier 3 — ditunda, belum dikerjain)

Dua item polish dari audit keamanan terakhir, sengaja ditunda sampai COTS minggu ini kelar:

1. **Render detail per-kriteria setelah submit.** `submit1`/`submit2` udah balikin `details`
   (per kriteria: cards, navbarSearch, customCss, semantic / search, fetchRender, favorite)
   tapi UI cuma nampilin skor total. Idealnya ditampilin biar siswa tau persis bagian mana
   yang kurang.
2. **Banner lebih nyolok buat momen penting.** Fallback ke-trigger, auto-submit pas waktu
   habis, dan skor saat ini cuma muncul sebagai bubble chat kecil (font tulisan tangan,
   ~290px) — gampang kelewat pas lagi under time pressure. Perlu banner di area kerja utama
   (`.main`), chat panel dibiarin buat flavor text aja.

## Known risk yang masih ada (Tier 2, sebagian)

- Checkpoint `code1`/`code2` ke-throttle tiap ~12 detik / blur — kalau PC crash persis di
  antara dua checkpoint, progress beberapa detik terakhir tetep bisa ilang (trade-off
  disengaja biar gak nembak request tiap keystroke).
- `vm.Script` timeout dinaikin ke 4 detik dan gak hard-zero lagi kalau timeout, tapi kode
  siswa yang bener-bener nge-hang parah tetep bakal kena fallback (dicap 30%) — ini
  disengaja (anti infinite-loop), bukan bug.
