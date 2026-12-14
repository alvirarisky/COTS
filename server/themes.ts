import type { Item, Theme } from "../shared/types.js";

type ThemeSeed = {
  id: string;
  label: string;
  items: { name: string; category: string; min: number; max: number }[];
};

// 20 tema bisnis kecil — cukup banyak biar kelas 30+ orang jarang kebagian tema sama.
const POOL: ThemeSeed[] = [
  { id: "kedai-kopi", label: "Kedai Kopi Senja", items: [
    { name: "Kopi Susu Gula Aren", category: "Minuman", min: 18000, max: 25000 },
    { name: "Americano", category: "Minuman", min: 15000, max: 22000 },
    { name: "Croissant Coklat", category: "Snack", min: 17000, max: 24000 },
    { name: "Roti Bakar Keju", category: "Snack", min: 15000, max: 20000 },
    { name: "Matcha Latte", category: "Minuman", min: 20000, max: 28000 },
  ]},
  { id: "toko-buku", label: "Toko Buku Rak Tua", items: [
    { name: "Novel Fiksi Lokal", category: "Fiksi", min: 65000, max: 95000 },
    { name: "Komik Serial Petualangan", category: "Komik", min: 35000, max: 55000 },
    { name: "Buku Catatan Kulit", category: "Alat Tulis", min: 25000, max: 40000 },
    { name: "Ensiklopedia Sains Anak", category: "Non-Fiksi", min: 85000, max: 120000 },
    { name: "Pulpen Gel Set", category: "Alat Tulis", min: 18000, max: 30000 },
  ]},
  { id: "klinik-hewan", label: "Klinik Hewan Sahabat", items: [
    { name: "Vaksin Rabies Kucing", category: "Vaksinasi", min: 120000, max: 180000 },
    { name: "Grooming Lengkap Anjing", category: "Grooming", min: 90000, max: 150000 },
    { name: "Vitamin Bulu Kucing", category: "Suplemen", min: 45000, max: 70000 },
    { name: "Konsultasi Dokter Hewan", category: "Konsultasi", min: 75000, max: 110000 },
    { name: "Pasir Kucing Wangi 5kg", category: "Perlengkapan", min: 35000, max: 55000 },
  ]},
  { id: "toko-tanaman", label: "Toko Tanaman Hijau Daun", items: [
    { name: "Monstera Deliciosa", category: "Tanaman Hias", min: 85000, max: 150000 },
    { name: "Pot Keramik Motif", category: "Pot & Media", min: 30000, max: 60000 },
    { name: "Pupuk Organik Cair", category: "Perawatan", min: 20000, max: 35000 },
    { name: "Kaktus Mini Set", category: "Tanaman Hias", min: 25000, max: 45000 },
    { name: "Gunting Taman", category: "Alat", min: 40000, max: 65000 },
  ]},
  { id: "toko-sepatu", label: "Toko Sepatu Langkah Kita", items: [
    { name: "Sneakers Kanvas Putih", category: "Sneakers", min: 150000, max: 250000 },
    { name: "Sepatu Lari Ringan", category: "Olahraga", min: 220000, max: 350000 },
    { name: "Sandal Jepit Karet", category: "Sandal", min: 25000, max: 45000 },
    { name: "Sepatu Formal Kulit", category: "Formal", min: 300000, max: 450000 },
    { name: "Kaos Kaki Motif", category: "Aksesoris", min: 15000, max: 25000 },
  ]},
  { id: "warung-makan", label: "Warung Makan Bu Ratna", items: [
    { name: "Nasi Ayam Geprek", category: "Makanan Berat", min: 15000, max: 20000 },
    { name: "Nasi Goreng Spesial", category: "Makanan Berat", min: 17000, max: 22000 },
    { name: "Es Teh Manis", category: "Minuman", min: 5000, max: 8000 },
    { name: "Tahu Tempe Goreng", category: "Lauk", min: 6000, max: 10000 },
    { name: "Kerupuk Udang", category: "Camilan", min: 3000, max: 5000 },
  ]},
  { id: "toko-mainan", label: "Toko Mainan Ceria", items: [
    { name: "Lego Petualangan", category: "Edukasi", min: 150000, max: 280000 },
    { name: "Boneka Beruang Besar", category: "Boneka", min: 80000, max: 140000 },
    { name: "Mobil Remote Control", category: "Elektronik", min: 120000, max: 220000 },
    { name: "Puzzle 500 Keping", category: "Edukasi", min: 45000, max: 75000 },
    { name: "Gelembung Sabun Raksasa", category: "Outdoor", min: 20000, max: 35000 },
  ]},
  { id: "toko-aksesoris", label: "Toko Aksesoris Kilau", items: [
    { name: "Gelang Rantai Perak", category: "Gelang", min: 40000, max: 70000 },
    { name: "Anting Mutiara Imitasi", category: "Anting", min: 25000, max: 45000 },
    { name: "Kalung Liontin Hati", category: "Kalung", min: 50000, max: 90000 },
    { name: "Cincin Minimalis", category: "Cincin", min: 30000, max: 55000 },
    { name: "Jepit Rambut Mutiara", category: "Rambut", min: 15000, max: 25000 },
  ]},
  { id: "bengkel-motor", label: "Bengkel Motor Jaya Abadi", items: [
    { name: "Ganti Oli Mesin", category: "Servis", min: 45000, max: 75000 },
    { name: "Tune Up Karburator", category: "Servis", min: 60000, max: 95000 },
    { name: "Ban Luar Motor", category: "Sparepart", min: 180000, max: 280000 },
    { name: "Aki Kering 12V", category: "Sparepart", min: 300000, max: 450000 },
    { name: "Helm Half Face", category: "Aksesoris", min: 120000, max: 200000 },
  ]},
  { id: "toko-roti", label: "Toko Roti Harum Manis", items: [
    { name: "Roti Sobek Keju", category: "Roti", min: 22000, max: 32000 },
    { name: "Donat Coklat Keju", category: "Donat", min: 8000, max: 13000 },
    { name: "Kue Tart Ulang Tahun Mini", category: "Kue", min: 85000, max: 140000 },
    { name: "Brownies Panggang", category: "Kue", min: 35000, max: 55000 },
    { name: "Baguette Gandum", category: "Roti", min: 20000, max: 30000 },
  ]},
  { id: "studio-foto", label: "Studio Foto Kenangan", items: [
    { name: "Paket Foto Wisuda", category: "Paket Studio", min: 150000, max: 250000 },
    { name: "Cetak Foto A4 Glossy", category: "Cetak", min: 15000, max: 25000 },
    { name: "Sewa Kamera Mirrorless", category: "Sewa Alat", min: 200000, max: 350000 },
    { name: "Bingkai Foto Kayu", category: "Aksesoris", min: 35000, max: 60000 },
    { name: "Paket Foto Produk UMKM", category: "Paket Studio", min: 180000, max: 300000 },
  ]},
  { id: "toko-elektronik", label: "Toko Elektronik Terang Benderang", items: [
    { name: "Lampu LED Pintar", category: "Lampu", min: 55000, max: 90000 },
    { name: "Power Bank 10000mAh", category: "Aksesoris", min: 95000, max: 160000 },
    { name: "Kabel Data USB-C", category: "Aksesoris", min: 25000, max: 45000 },
    { name: "Speaker Bluetooth Mini", category: "Audio", min: 120000, max: 220000 },
    { name: "Kipas Angin Portable", category: "Rumah Tangga", min: 65000, max: 110000 },
  ]},
  { id: "toko-herbal", label: "Toko Jamu & Herbal Waras", items: [
    { name: "Jamu Kunyit Asam Botol", category: "Minuman Herbal", min: 12000, max: 20000 },
    { name: "Madu Hutan Murni 500ml", category: "Madu", min: 85000, max: 140000 },
    { name: "Minyak Kayu Putih", category: "Perawatan", min: 15000, max: 25000 },
    { name: "Teh Herbal Daun Kelor", category: "Teh", min: 20000, max: 35000 },
    { name: "Kapsul Jahe Merah", category: "Suplemen", min: 40000, max: 65000 },
  ]},
  { id: "laundry", label: "Laundry Kilat Wangi", items: [
    { name: "Cuci Setrika Reguler/kg", category: "Layanan", min: 7000, max: 10000 },
    { name: "Cuci Kilat 3 Jam/kg", category: "Layanan", min: 12000, max: 18000 },
    { name: "Cuci Sepatu Deep Clean", category: "Layanan", min: 35000, max: 55000 },
    { name: "Cuci Bed Cover Besar", category: "Layanan", min: 40000, max: 65000 },
    { name: "Setrika Saja/kg", category: "Layanan", min: 5000, max: 8000 },
  ]},
  { id: "toko-kue-kering", label: "Toko Kue Kering Lebaran", items: [
    { name: "Nastar Premium Toples", category: "Kue Kering", min: 65000, max: 110000 },
    { name: "Kastengel Keju Edam", category: "Kue Kering", min: 75000, max: 120000 },
    { name: "Putri Salju", category: "Kue Kering", min: 55000, max: 90000 },
    { name: "Lidah Kucing Coklat", category: "Kue Kering", min: 50000, max: 85000 },
    { name: "Sagu Keju", category: "Kue Kering", min: 45000, max: 75000 },
  ]},
  { id: "toko-olahraga", label: "Toko Olahraga Semangat Juang", items: [
    { name: "Matras Yoga Anti Slip", category: "Fitness", min: 85000, max: 140000 },
    { name: "Bola Basket Outdoor", category: "Bola", min: 120000, max: 200000 },
    { name: "Dumbbell Set 5kg", category: "Fitness", min: 150000, max: 250000 },
    { name: "Jersey Futsal Custom", category: "Pakaian", min: 95000, max: 160000 },
    { name: "Botol Minum Olahraga", category: "Aksesoris", min: 35000, max: 55000 },
  ]},
  { id: "toko-kerajinan", label: "Toko Kerajinan Tangan Lokal", items: [
    { name: "Tas Anyaman Rotan", category: "Tas", min: 95000, max: 160000 },
    { name: "Dompet Kulit Handmade", category: "Dompet", min: 70000, max: 120000 },
    { name: "Gantungan Kunci Ukir Kayu", category: "Souvenir", min: 15000, max: 25000 },
    { name: "Vas Bunga Keramik Lukis", category: "Dekorasi", min: 60000, max: 100000 },
    { name: "Topi Anyaman Pandan", category: "Aksesoris", min: 45000, max: 75000 },
  ]},
  { id: "toko-kacamata", label: "Toko Kacamata Lensa Jernih", items: [
    { name: "Kacamata Baca Anti Radiasi", category: "Kacamata Baca", min: 85000, max: 140000 },
    { name: "Kacamata Hitam Polarized", category: "Kacamata Hitam", min: 120000, max: 220000 },
    { name: "Lensa Kontak Harian", category: "Lensa Kontak", min: 65000, max: 110000 },
    { name: "Cairan Pembersih Lensa", category: "Perawatan", min: 25000, max: 40000 },
    { name: "Frame Kacamata Minimalis", category: "Frame", min: 95000, max: 160000 },
  ]},
  { id: "toko-alat-musik", label: "Toko Alat Musik Nada Ceria", items: [
    { name: "Gitar Akustik Pemula", category: "Gitar", min: 450000, max: 750000 },
    { name: "Ukulele Soprano", category: "Ukulele", min: 180000, max: 300000 },
    { name: "Senar Gitar Set", category: "Aksesoris", min: 35000, max: 60000 },
    { name: "Harmonika 10 Lubang", category: "Alat Tiup", min: 85000, max: 140000 },
    { name: "Kapo Gitar", category: "Aksesoris", min: 25000, max: 45000 },
  ]},
  { id: "toko-camilan", label: "Toko Camilan Pedas Nagih", items: [
    { name: "Keripik Singkong Balado", category: "Keripik", min: 15000, max: 25000 },
    { name: "Basreng Pedas Daun Jeruk", category: "Camilan Pedas", min: 18000, max: 28000 },
    { name: "Seblak Kering Kemasan", category: "Camilan Pedas", min: 20000, max: 32000 },
    { name: "Makaroni Pedas Level 5", category: "Camilan Pedas", min: 16000, max: 26000 },
    { name: "Kacang Telur Original", category: "Kacang", min: 12000, max: 20000 },
  ]},
];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function assignTheme(seedKey: string): Theme {
  const rand = mulberry32(hashSeed(seedKey));
  const picked = POOL[Math.floor(rand() * POOL.length)];
  const items: Item[] = picked.items.map((it, i) => {
    const raw = it.min + rand() * (it.max - it.min);
    const price = Math.round(raw / 500) * 500;
    return { id: `${picked.id}-${i + 1}`, name: it.name, price, category: it.category };
  });
  return { id: picked.id, label: picked.label, items };
}

export const THEME_COUNT = POOL.length;
