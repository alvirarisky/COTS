import type { Theme } from "../shared/types.js";

const DEV_NOTE_1 = `<!-- kalo ada intern baca ini: semangat ya, project ini emang berantakan dari awal 😭 -->
<!-- —dev sebelumnya, yang kabur demi healing -->`;

const DEV_NOTE_2 = `// btw aku taro data di sini biar gampang, maaf ga sempet beresin fetch-nya 🙏
// —dev sebelumnya`;

const FALLBACK_NOTE = `<!-- ini kerangka cadangan dari Kak Rini karena waktu abis duluan — masih starter,`
  + ` BUKAN jawaban jadi. TODO di bawah tetep harus kamu isi sendiri. -->`;

// PENTING: kerangka cadangan ini SENGAJA dibikin sama persis "belum selesai"-nya kayak
// starter normal (lihat src/starters-client.ts). Ini bukan bug — versi lama yang kasih
// solusi 100% jadi itu lubang integritas nilai (baca audit): orang bisa sengaja diemin
// tiket sampai waktu habis, dapet kode jadi gratis + nilai di-cap 30% yang kadang masih
// lebih tinggi dari usaha beneran. Jangan dikembaliin ke versi "udah jadi".

export function t1Fallback(theme: Theme): string {
  const itemsJs = JSON.stringify(theme.items, null, 2);
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${theme.label}</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <style>
    /* TODO: tambahin minimal 1 custom CSS di sini (warna aksen/hover beda dari default Bootstrap) */
  </style>
</head>
<body>
${DEV_NOTE_1}
${FALLBACK_NOTE}

  <!-- TODO: bikin navbar judul tema + input search (id="searchInput"), belum perlu difungsikan -->

  <main class="container my-4">
    <!-- TODO: render 5 item di bawah ini jadi grid kartu Bootstrap (nama, harga format rupiah, badge kategori) -->
    <div class="row g-3" id="cardGrid"></div>
  </main>

  <script>
    ${DEV_NOTE_2}
    const items = ${itemsJs.split("\n").join("\n    ")};

    // TODO: loop "items" dan render jadi kartu Bootstrap di dalam #cardGrid
  </script>
  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>
`;
}

export function t2Fallback(theme: Theme): string {
  const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  const cards = theme.items
    .map(
      (it) => `      <div class="col-12 col-sm-6 col-lg-4">
        <div class="card h-100 shadow-sm">
          <div class="card-body">
            <h5 class="card-title">${it.name}</h5>
            <span class="badge text-bg-secondary mb-2">${it.category}</span>
            <p class="card-text fw-semibold">${rupiah(it.price)}</p>
          </div>
        </div>
      </div>`,
    )
    .join("\n");
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${theme.label}</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <style>
    .card:hover { border-color: #6f42c1; }
  </style>
</head>
<body>
${DEV_NOTE_1}
${FALLBACK_NOTE}
  <nav class="navbar navbar-expand bg-light border-bottom">
    <div class="container">
      <span class="navbar-brand">${theme.label}</span>
      <input id="searchInput" class="form-control w-auto ms-auto" type="search" placeholder="Cari produk...">
    </div>
  </nav>
  <main class="container my-4">
    <!-- TODO: ganti isi statis ini jadi fetch GET /api/mock/items & render ulang dari respons -->
    <section class="row g-3" id="cardGrid">
${cards}
    </section>
  </main>
  <script>
    ${DEV_NOTE_2}
    // TODO 1: fungsikan #searchInput biar filter kartu real-time
    // TODO 2: fetch("/api/mock/items") pas halaman dimuat, render ulang dari respons
    // TODO 3: tambahin tombol favorite di tiap kartu yang POST ke /api/mock/favorite
  </script>
  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>
`;
}
