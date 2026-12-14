import type { Theme } from "../shared/types.js";

const DEV_NOTE_1 = `<!-- kalo ada intern baca ini: semangat ya, project ini emang berantakan dari awal 😭 -->
<!-- —dev sebelumnya, yang kabur demi healing -->`;

const DEV_NOTE_2 = `// btw aku taro data di sini biar gampang, maaf ga sempet beresin fetch-nya 🙏
// —dev sebelumnya`;

export function t1StarterClient(theme: Theme): string {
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
