import type { Question, Answer } from "../shared/types.js";

export const questions: (Question & { expected: Answer; explanation: string })[] = [
  {
    id: "mvc",
    number: 1,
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
    number: 2,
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
    number: 3,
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
    number: 4,
    title: "Jejak satu klik favorite",
    context:
      "Kak Rini mau mastiin kamu paham urutan kejadian dari klik tombol di Tiket 2 sampai kartu produk berubah tampilannya.",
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
    number: 5,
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
    number: 6,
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
];

export const TICKET3_TOTAL = questions.length;

export function publicQuestion(i: number): Question {
  const { expected, explanation, ...q } = questions[i];
  return q;
}

export function grade(i: number, answer: Answer): boolean {
  const expected = questions[i].expected;
  if (Array.isArray(expected)) {
    return (
      Array.isArray(answer) &&
      answer.length === expected.length &&
      expected.every((e, idx) => e === answer[idx])
    );
  }
  return answer === expected;
}
