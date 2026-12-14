import type { Theme } from "../shared/types.js";

const rupiah = (n: number) =>
  "Rp" + n.toLocaleString("id-ID", { maximumFractionDigits: 0 });

const DEV_NOTE_1 = `<!-- kalo ada intern baca ini: semangat ya, project ini emang berantakan dari awal 😭 -->
<!-- —dev sebelumnya, yang kabur demi healing -->`;

const DEV_NOTE_2 = `// btw aku taro data di sini biar gampang, maaf ga sempet beresin fetch-nya 🙏
// —dev sebelumnya`;

export function t1Starter(theme: Theme): string {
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

export function t1Fallback(theme: Theme): string {
  const cards = theme.items
    .map(
      (it) => `      <div class="col-12 col-sm-6 col-lg-4">
        <div class="card h-100 shadow-sm product-card">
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
    .product-card { transition: transform .15s ease, border-color .15s ease; border-color: #dee2e6; }
    .product-card:hover { transform: translateY(-4px); border-color: #6f42c1; }
    .navbar-brand { color: #6f42c1 !important; font-weight: 700; }
  </style>
</head>
<body>
${DEV_NOTE_1}
  <nav class="navbar navbar-expand bg-light border-bottom">
    <div class="container">
      <span class="navbar-brand">${theme.label}</span>
      <input id="searchInput" class="form-control w-auto ms-auto" type="search" placeholder="Cari produk...">
    </div>
  </nav>
  <main class="container my-4">
    <section class="row g-3" id="cardGrid">
${cards}
    </section>
  </main>
  <footer class="text-center text-muted small py-4">&copy; ${theme.label}</footer>
  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>
`;
}

export function t2Fallback(theme: Theme): string {
  const base = t1Fallback(theme);
  const script = `
  <script>
    ${DEV_NOTE_2}
    let allItems = [];

    async function loadItems() {
      const res = await fetch("/api/mock/items");
      const data = await res.json();
      allItems = data.items;
      render(allItems);
    }

    function render(list) {
      const grid = document.getElementById("cardGrid");
      grid.innerHTML = list.map(it => \`
        <div class="col-12 col-sm-6 col-lg-4">
          <div class="card h-100 shadow-sm product-card">
            <div class="card-body">
              <h5 class="card-title">\${it.name}</h5>
              <span class="badge text-bg-secondary mb-2">\${it.category}</span>
              <p class="card-text fw-semibold">Rp\${it.price.toLocaleString("id-ID")}</p>
              <button class="btn btn-sm btn-outline-danger fav-btn" data-id="\${it.id}">
                \${it.favorite ? "♥ Favorit" : "♡ Favoritkan"}
              </button>
            </div>
          </div>
        </div>\`).join("");
      grid.querySelectorAll(".fav-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
          const res = await fetch("/api/mock/favorite", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: btn.dataset.id }),
          });
          const data = await res.json();
          const item = allItems.find(i => i.id === data.item.id);
          if (item) item.favorite = data.item.favorite;
          render(allItems);
          document.getElementById("searchInput").dispatchEvent(new Event("input"));
        });
      });
    }

    document.getElementById("searchInput").addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      render(allItems.filter(it => it.name.toLowerCase().includes(q)));
    });

    loadItems();
  <\/script>
`;
  return base.replace("</body>", `${script}</body>`);
}
