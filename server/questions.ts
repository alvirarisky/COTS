import type { Question, Answer } from "../shared/types.js";
import { seededShuffle } from "../shared/rng.js";

type BankQuestion = Question & { expected: Answer; explanation: string };

// Pool soal lebih besar dari yang bener-bener dipakai per run (lihat TICKET3_PER_RUN) —
// per run cuma ambil subset acak (seeded dari run.id) dengan urutan acak juga, jadi gak
// ada satu "bank jawaban 6 soal" tetap yang bisa dihafalin & disebar.
const POOL: BankQuestion[] = [
  {
    id: "mvc",
    number: 0,
    title: "Siapa ngurus apa?",
    context:
      "Fitur favorite dari Tiket 2 harus nyambung ke Laravel. Kak Rini minta kamu pulihkan pembagian tugas MVC-nya dulu sebelum nyentuh kode.",
    instruction: "Cocokkan tanggung jawab berikut dengan komponen MVC yang tepat.",
    kind: "match",
    rows: [
      "Nyimpen & nge-update status favorite suatu produk",
      "Nerima request POST dan nentuin respons JSON",
      "(Tidak dipakai di request AJAX ini, hanya render halaman penuh)",
    ],
    options: [
      { id: "model", text: "Model (Eloquent)" },
      { id: "controller", text: "Controller" },
      { id: "view", text: "View (Blade)" },
    ],
    expected: ["model", "controller", "view"],
    explanation:
      "Model mengelola data & state (favorite tersimpan di database lewat Eloquent). Controller menerima request dan menyusun respons JSON. View (Blade) tidak dipakai karena respons favorite berupa JSON untuk fetch, bukan halaman HTML penuh.",
  },
  {
    id: "route",
    number: 0,
    title: "Alamat yang benar buat tombol favorite",
    context:
      "Tombol favorite di Tiket 2 ngirim fetch ke server. Kak Rini nanya: route Laravel mana yang cocok nerima aksi itu?",
    instruction: "Pilih definisi route yang paling tepat untuk aksi favorite satu produk.",
    kind: "single",
    options: [
      { id: "get", text: "Route::get('/toko/{id}/favorite', [ProdukController::class, 'favorite']);" },
      { id: "post", text: "Route::post('/toko/{id}/favorite', [ProdukController::class, 'favorite']);" },
      { id: "post-noparam", text: "Route::post('/toko/favorite', [ProdukController::class, 'favorite']);" },
      { id: "put-store", text: "Route::put('/toko/{id}/favorite', [ProdukController::class, 'store']);" },
    ],
    expected: "post",
    explanation:
      "Aksi favorite mengubah state di server (toggle), jadi harus pakai method POST, bukan GET. ID produk perlu jadi parameter route ({id}) biar controller tahu produk mana yang di-favorite-kan, dan method yang dipanggil harus benar-benar bernama favorite.",
  },
  {
    id: "migration-eloquent",
    number: 0,
    title: "Kolom yang hilang dari tabel",
    context:
      "Tabel produk di database belum punya cara nyimpen status favorite. Kak Rini minta kamu samain struktur migration dengan query Eloquent yang dipakai controller.",
    instruction: "Cocokkan tiap kebutuhan dengan potongan kode migration/Eloquent yang tepat.",
    kind: "match",
    rows: [
      "Menambah kolom boolean favorite ke tabel produk",
      "Mengambil satu produk berdasarkan ID",
      "Mengubah nilai favorite lalu menyimpannya",
    ],
    options: [
      { id: "a", text: "$table->boolean('favorite')->default(false);" },
      { id: "b", text: "Produk::findOrFail($id);" },
      { id: "c", text: "$produk->favorite = !$produk->favorite; $produk->save();" },
    ],
    expected: ["a", "b", "c"],
    explanation:
      "Migration menambah kolom lewat $table->boolean(...)->default(false). Mengambil satu baris berdasarkan primary key pakai findOrFail($id) (otomatis 404 kalau tidak ketemu). Toggle nilai lalu simpan permanen butuh assignment plus save().",
  },
  {
    id: "flow",
    number: 0,
    title: "Jejak satu klik favorite",
    context:
      "Kak Rini mau mastiin kamu paham urutan kejadian dari klik tombol di Tiket 2 sampai kartu produk berubah tampilannya. Btw, dia nemu komentar lanjutan dari dev yang kabur di commit terakhir: \"ini terakhir aku benerin sebelum cabut — servernya beneran belum connect, fetch-nya masih manggil alamat yang gak ada controllernya :(\" — mungkin ini clue kenapa fitur ini belum jalan dari awal.",
    instruction: "Urutkan langkah-langkah berikut dari yang paling awal.",
    kind: "order",
    options: [
      { id: "click", text: "User klik tombol favorite di kartu produk" },
      { id: "fetch", text: "JavaScript mengirim fetch POST ke /toko/{id}/favorite" },
      { id: "controller", text: "Controller menerima request, cari produk, toggle & simpan" },
      { id: "json", text: "Controller mengembalikan response()->json([...])" },
      { id: "render", text: "JavaScript menerima JSON lalu memperbarui tampilan kartu" },
    ],
    expected: ["click", "fetch", "controller", "json", "render"],
    explanation:
      "Alurnya: klik tombol → fetch POST ke server → controller memproses & menyimpan perubahan → controller membalas JSON → JavaScript di browser memakai JSON itu untuk update tampilan tanpa reload halaman.",
  },
  {
    id: "json-return",
    number: 0,
    title: "Balikin jawaban yang bisa dibaca fetch",
    context:
      "JavaScript di Tiket 2 nunggu respons JSON biar bisa langsung update UI. Kak Rini nanya cara controller membalasnya dengan benar.",
    instruction: "Pilih cara yang tepat untuk mengembalikan data JSON dari controller Laravel.",
    kind: "single",
    options: [
      { id: "view", text: "return view('produk.show', compact('produk'));" },
      { id: "echo", text: "echo json_encode($produk);" },
      { id: "json", text: "return response()->json(['favorite' => $produk->favorite]);" },
      { id: "redirect", text: "return redirect()->route('produk.show', $produk->id);" },
    ],
    expected: "json",
    explanation:
      "response()->json(...) adalah cara resmi Laravel mengembalikan data JSON dengan header Content-Type yang benar, siap dibaca oleh fetch di JavaScript. view() dan redirect() menghasilkan HTML/redirect, bukan data mentah untuk AJAX.",
  },
  {
    id: "validation",
    number: 0,
    title: "Jangan biarkan ID sembarangan lolos",
    context:
      "Kalau ID produk yang dikirim dari fetch tidak ada di database, server harus menolak dengan rapi, bukan error mentah atau diam-diam sukses.",
    instruction: "Pilih cara yang tepat untuk mencegah ID produk yang tidak valid diproses.",
    kind: "single",
    options: [
      { id: "findOrFail", text: "Gunakan Produk::findOrFail($id) supaya otomatis melempar 404 jika ID tidak ditemukan." },
      { id: "find-null", text: "Gunakan Produk::find($id) lalu abaikan saja hasilnya walau null." },
      { id: "trust", text: "Langsung proses $id tanpa pengecekan karena frontend sudah dipercaya." },
      { id: "all", text: "Ambil semua produk dengan Produk::all() lalu pilih salah satu secara acak." },
    ],
    expected: "findOrFail",
    explanation:
      "findOrFail($id) memastikan server menolak ID yang tidak ada di database dengan respons 404 yang rapi, alih-alih meneruskan null diam-diam atau mempercayai input dari client tanpa validasi.",
  },
  {
    id: "middleware",
    number: 0,
    title: "Siapa yang boleh nge-favorite?",
    context: "Klien minta cuma pengguna yang login yang boleh nge-favorite-in produk.",
    instruction: "Pilih cara paling tepat membatasi akses route favorite ke pengguna yang login.",
    kind: "single",
    options: [
      { id: "middleware", text: "Pasang middleware('auth') di route atau grup route favorite." },
      { id: "if-blade", text: "Sembunyikan tombolnya pakai @if di Blade, server tetap terima semua request." },
      { id: "js-check", text: "Cek status login di JavaScript sebelum fetch dikirim." },
      { id: "none", text: "Gak perlu, toh cuma fitur kecil." },
    ],
    expected: "middleware",
    explanation:
      "Middleware('auth') menolak request di sisi server sebelum sampai controller — satu-satunya cara yang gak bisa dilewatin cuma dengan modifikasi di browser. Sembunyiin tombol di Blade atau cek di JS cuma kosmetik, servernya tetap harus divalidasi.",
  },
  {
    id: "mass-assignment",
    number: 0,
    title: "Field yang boleh diisi massal",
    context: "Controller nerima data lewat $request->all() terus langsung Produk::create(...).",
    instruction: "Cocokkan konsep Eloquent berikut dengan fungsinya.",
    kind: "match",
    rows: [
      "Daftar kolom yang boleh diisi lewat mass assignment",
      "Daftar kolom yang sengaja gak boleh diisi lewat mass assignment",
      "Query builder yang ambil semua baris tanpa filter",
    ],
    options: [
      { id: "fillable", text: "$fillable" },
      { id: "guarded", text: "$guarded" },
      { id: "all", text: "Model::all()" },
    ],
    expected: ["fillable", "guarded", "all"],
    explanation:
      "$fillable mendaftar kolom yang boleh diisi massal (whitelist). $guarded kebalikannya, daftar yang diproteksi. Model::all() sekadar ambil semua baris, gak ada hubungannya sama mass assignment.",
  },
  {
    id: "n-plus-one",
    number: 0,
    title: "Kenapa halaman toko lemot",
    context: "Daftar toko nampilin nama pemilik tiap toko, tapi query-nya bikin halaman lemot banget pas datanya banyak.",
    instruction: "Urutkan langkah memperbaiki masalah N+1 query ini dari diagnosis sampai solusi.",
    kind: "order",
    options: [
      { id: "notice", text: "Sadar query ke tabel pemilik jalan berkali-kali, satu per toko" },
      { id: "debugbar", text: "Cek query log / debugbar buat konfirmasi jumlah query meledak" },
      { id: "with", text: "Ganti query jadi Toko::with('pemilik')->get()" },
      { id: "retest", text: "Cek ulang jumlah query setelah pakai eager loading" },
    ],
    expected: ["notice", "debugbar", "with", "retest"],
    explanation:
      "Diagnosis dulu (notice lemot, cek jumlah query via debugbar/log), baru eager load relasi pakai with() biar query-nya cuma jalan sekali buat semua toko, lalu verifikasi lagi jumlah query-nya udah turun.",
  },
  {
    id: "csrf",
    number: 0,
    title: "Request ditolak 419",
    context: "Form favorite yang dikirim lewat fetch malah kena error 419 Page Expired.",
    instruction: "Pilih penyebab & solusi paling tepat untuk error ini.",
    kind: "single",
    options: [
      { id: "csrf-token", text: "Token CSRF gak disertain di header request — tambahin header X-CSRF-TOKEN dari meta tag." },
      { id: "wrong-port", text: "Portnya salah, harusnya pakai port 8080." },
      { id: "db-down", text: "Database-nya mati." },
      { id: "wrong-method", text: "Harusnya pakai method GET, bukan POST." },
    ],
    expected: "csrf-token",
    explanation:
      "419 di Laravel biasanya berarti token CSRF hilang/kedaluwarsa. Untuk request AJAX, token dari meta tag csrf-token harus disertakan di header X-CSRF-TOKEN (atau pakai axios yang otomatis nanganin ini).",
  },
  {
    id: "env-config",
    number: 0,
    title: "Konfigurasi yang kebawa ke produksi",
    context: "Setelah deploy, aplikasi masih nampilin error detail lengkap ke pengunjung biasa.",
    instruction: "Cocokkan pengaturan .env dengan efeknya.",
    kind: "match",
    rows: [
      "Supaya error detail gak ditampilin ke publik",
      "Supaya koneksi database dibaca dari environment, bukan hardcode",
      "Menentukan environment aplikasi saat ini",
    ],
    options: [
      { id: "debug", text: "APP_DEBUG=false" },
      { id: "dbenv", text: "DB_HOST, DB_USERNAME, DB_PASSWORD di .env" },
      { id: "appenv", text: "APP_ENV=production" },
    ],
    expected: ["debug", "dbenv", "appenv"],
    explanation:
      "APP_DEBUG=false mematikan halaman error detail di depan publik. Kredensial database memang idealnya di .env, bukan hardcode di kode. APP_ENV menandai environment aplikasi (local/staging/production).",
  },
  {
    id: "status-code",
    number: 0,
    title: "Kode status yang pas",
    context: "Controller favorite butuh balikin status HTTP yang sesuai tiap kondisi, bukan selalu 200.",
    instruction: "Cocokkan kondisi dengan kode status HTTP yang paling tepat.",
    kind: "match",
    rows: [
      "Produk dengan ID tersebut berhasil ditemukan & diubah",
      "Produk dengan ID tersebut tidak ada di database",
      "Request body-nya gak valid (misal id kosong)",
    ],
    options: [
      { id: "200", text: "200 OK" },
      { id: "404", text: "404 Not Found" },
      { id: "422", text: "422 Unprocessable Entity" },
    ],
    expected: ["200", "404", "422"],
    explanation:
      "200 OK untuk operasi yang berhasil. 404 untuk resource yang gak ditemukan. 422 lazim dipakai Laravel buat response validasi gagal.",
  },
  {
    id: "seeder",
    number: 0,
    title: "Data contoh biar gampang ditest",
    context: "Tim mau tabel produk keisi data contoh otomatis tiap kali database di-reset, tanpa isi manual tiap kali.",
    instruction: "Pilih cara paling tepat buat kebutuhan ini.",
    kind: "single",
    options: [
      { id: "seeder", text: "Bikin Seeder/Factory lalu jalanin php artisan db:seed." },
      { id: "manual-insert", text: "Insert manual lewat phpMyAdmin tiap kali reset." },
      { id: "hardcode-view", text: "Hardcode datanya langsung di file Blade." },
      { id: "csv-copy", text: "Copy-paste isi file CSV ke kolom database satu-satu." },
    ],
    expected: "seeder",
    explanation:
      "Seeder (dipadu Factory buat data acak/realistis) dirancang persis buat kasus ini: data contoh yang konsisten & gampang diulang tiap migrate:fresh --seed, tanpa kerjaan manual berulang.",
  },
  {
    id: "blade-vs-json",
    number: 0,
    title: "Satu controller, dua jenis permintaan",
    context: "Halaman /toko dibuka biasa lewat browser (ngarep HTML), tapi endpoint favorite dipanggil lewat fetch (ngarep JSON).",
    instruction: "Urutkan alasan kenapa kedua endpoint ini boleh beda format respons, dari premis sampai kesimpulan.",
    kind: "order",
    options: [
      { id: "premise1", text: "Browser yang buka /toko langsung butuh HTML utuh buat dirender" },
      { id: "premise2", text: "JavaScript yang fetch /toko/{id}/favorite cuma butuh data, bukan tampilan" },
      { id: "conclusion", text: "Maka /toko pakai view(), endpoint favorite pakai response()->json()" },
    ],
    expected: ["premise1", "premise2", "conclusion"],
    explanation:
      "Format respons ditentukan oleh siapa yang minta dan buat apa: browser yang merender halaman butuh HTML (view()), sedangkan kode JavaScript yang cuma mau data buat update UI butuh JSON mentah (response()->json()).",
  },
];

// Jumlah soal yang beneran dijalanin tiap run — tetap 6 biar bobot 45 poin gampang
// dihitung, tapi SOALNYA dan URUTANNYA beda-beda tiap run (lihat selectQuestions).
export const TICKET3_PER_RUN = 6;

export function selectQuestions(seedKey: string, count = TICKET3_PER_RUN): string[] {
  return seededShuffle(POOL, seedKey)
    .slice(0, count)
    .map((q) => q.id);
}

function findQuestion(id: string): BankQuestion {
  const q = POOL.find((p) => p.id === id);
  if (!q) throw Error("Soal tidak ditemukan.");
  return q;
}

export function publicQuestion(questionIds: string[], i: number): Question {
  const { expected, explanation, ...q } = findQuestion(questionIds[i]);
  return { ...q, number: i + 1 };
}

export function explanationFor(questionIds: string[], i: number): { expected: Answer; explanation: string } {
  const q = findQuestion(questionIds[i]);
  return { expected: q.expected, explanation: q.explanation };
}

export function questionAt(questionIds: string[], i: number): BankQuestion {
  return findQuestion(questionIds[i]);
}

// Partial credit: match/order dinilai per-posisi (pecahan benar), bukan all-or-nothing.
// single tetap biner (cuma ada satu jawaban yang masuk akal buat dinilai sebagian).
export function grade(questionIds: string[], i: number, answer: Answer): number {
  const q = findQuestion(questionIds[i]);
  const expected = q.expected;
  if (Array.isArray(expected)) {
    if (!Array.isArray(answer) || answer.length !== expected.length) return 0;
    const correctCount = expected.filter((e, idx) => e === answer[idx]).length;
    return correctCount / expected.length;
  }
  return answer === expected ? 1 : 0;
}
