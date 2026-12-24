// Örnek (uydurma) veri setleri. Gerçek projede bunlar bir API'den ya da veritabanından gelir.
// Karar modeli veriyi değil, veri setlerinin ŞEKLİNİ (zaman serisi mi, kategori mi) bilir.

export type Row = Record<string, string | number>;

export type DatasetShape = "timeseries" | "category" | "records";

export interface Dataset {
  id: string;
  label: string;
  domain: Domain;
  shape: DatasetShape;
  x: string; // zaman ya da kategori sütunu
  measures: string[]; // sayısal sütunlar
  rows: Row[];
}

export type Domain = "satis" | "urun" | "musteri" | "web" | "destek" | "stok";

const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

const monthly = (fn: (i: number) => Row): Row[] => AYLAR.map((ay, i) => ({ ay, ...fn(i) }));

export const DATASETS: Record<string, Dataset> = {
  satis_aylik: {
    id: "satis_aylik",
    label: "Aylık satışlar",
    domain: "satis",
    shape: "timeseries",
    x: "ay",
    measures: ["gelir", "hedef", "siparis"],
    rows: monthly((i) => ({
      gelir: Math.round(820 + i * 38 + Math.sin(i * 1.3) * 70),
      hedef: 850 + i * 35,
      siparis: Math.round(4100 + i * 160 + Math.cos(i) * 300),
    })),
  },
  satis_bolge: {
    id: "satis_bolge",
    label: "Bölgelere göre gelir",
    domain: "satis",
    shape: "category",
    x: "bolge",
    measures: ["gelir"],
    rows: [
      { bolge: "Marmara", gelir: 4120 },
      { bolge: "İç Anadolu", gelir: 2310 },
      { bolge: "Ege", gelir: 1980 },
      { bolge: "Akdeniz", gelir: 1540 },
      { bolge: "Karadeniz", gelir: 860 },
      { bolge: "Doğu", gelir: 640 },
    ],
  },
  satis_kategori: {
    id: "satis_kategori",
    label: "Kategorilere göre gelir",
    domain: "satis",
    shape: "category",
    x: "kategori",
    measures: ["gelir"],
    rows: [
      { kategori: "Elektronik", gelir: 4380 },
      { kategori: "Ev & Yaşam", gelir: 2650 },
      { kategori: "Giyim", gelir: 2120 },
      { kategori: "Kozmetik", gelir: 1270 },
      { kategori: "Kitap", gelir: 1030 },
    ],
  },
  urunler: {
    id: "urunler",
    label: "Ürün performansı",
    domain: "urun",
    shape: "records",
    x: "urun",
    measures: ["satis_adet", "gelir", "iade_orani"],
    rows: [
      { urun: "Kablosuz kulaklık", kategori: "Elektronik", satis_adet: 3820, gelir: 1146, iade_orani: 2.1 },
      { urun: "Akıllı saat", kategori: "Elektronik", satis_adet: 2140, gelir: 1712, iade_orani: 3.4 },
      { urun: "Kahve makinesi", kategori: "Ev & Yaşam", satis_adet: 1980, gelir: 990, iade_orani: 1.8 },
      { urun: "Koşu ayakkabısı", kategori: "Giyim", satis_adet: 1760, gelir: 704, iade_orani: 6.2 },
      { urun: "Nemlendirici krem", kategori: "Kozmetik", satis_adet: 1650, gelir: 248, iade_orani: 0.9 },
      { urun: "Robot süpürge", kategori: "Ev & Yaşam", satis_adet: 1210, gelir: 1452, iade_orani: 2.7 },
      { urun: "Mont", kategori: "Giyim", satis_adet: 1180, gelir: 590, iade_orani: 7.5 },
      { urun: "Roman seti", kategori: "Kitap", satis_adet: 1090, gelir: 196, iade_orani: 0.4 },
      { urun: "Tablet", kategori: "Elektronik", satis_adet: 940, gelir: 1316, iade_orani: 2.9 },
      { urun: "Yoga matı", kategori: "Ev & Yaşam", satis_adet: 870, gelir: 104, iade_orani: 1.2 },
    ],
  },
  musteri_aylik: {
    id: "musteri_aylik",
    label: "Aylık müşteri hareketi",
    domain: "musteri",
    shape: "timeseries",
    x: "ay",
    measures: ["yeni_musteri", "aktif_musteri", "kayip_musteri"],
    rows: monthly((i) => ({
      yeni_musteri: Math.round(1200 + i * 55 + Math.sin(i) * 120),
      aktif_musteri: Math.round(18400 + i * 610),
      kayip_musteri: Math.round(420 - i * 8 + Math.cos(i * 2) * 40),
    })),
  },
  musteri_segment: {
    id: "musteri_segment",
    label: "Müşteri segmentleri",
    domain: "musteri",
    shape: "category",
    x: "segment",
    measures: ["musteri"],
    rows: [
      { segment: "Sadık", musteri: 6200 },
      { segment: "Düzenli", musteri: 9800 },
      { segment: "Yeni", musteri: 5400 },
      { segment: "Risk altında", musteri: 2700 },
      { segment: "Uykuda", musteri: 1600 },
    ],
  },
  web_aylik: {
    id: "web_aylik",
    label: "Aylık web trafiği",
    domain: "web",
    shape: "timeseries",
    x: "ay",
    measures: ["ziyaret", "donusum_orani"],
    rows: monthly((i) => ({
      ziyaret: Math.round(142000 + i * 6100 + Math.sin(i * 0.9) * 9000),
      donusum_orani: Math.round((2.1 + i * 0.07 + Math.cos(i) * 0.15) * 100) / 100,
    })),
  },
  web_kaynak: {
    id: "web_kaynak",
    label: "Trafik kaynakları",
    domain: "web",
    shape: "category",
    x: "kaynak",
    measures: ["ziyaret"],
    rows: [
      { kaynak: "Organik arama", ziyaret: 81000 },
      { kaynak: "Doğrudan", ziyaret: 46000 },
      { kaynak: "Sosyal medya", ziyaret: 39000 },
      { kaynak: "Reklam", ziyaret: 27000 },
      { kaynak: "E-posta", ziyaret: 12000 },
    ],
  },
  destek_aylik: {
    id: "destek_aylik",
    label: "Aylık destek talepleri",
    domain: "destek",
    shape: "timeseries",
    x: "ay",
    measures: ["acilan", "cozulen", "ort_cozum_saat"],
    rows: monthly((i) => ({
      acilan: Math.round(640 + Math.sin(i * 1.1) * 90 + i * 12),
      cozulen: Math.round(610 + Math.sin(i * 1.1) * 85 + i * 13),
      ort_cozum_saat: Math.round((14 - i * 0.45 + Math.cos(i) * 1.2) * 10) / 10,
    })),
  },
  destek_konu: {
    id: "destek_konu",
    label: "Konulara göre talepler",
    domain: "destek",
    shape: "category",
    x: "konu",
    measures: ["adet"],
    rows: [
      { konu: "Kargo gecikmesi", adet: 2140 },
      { konu: "İade süreci", adet: 1620 },
      { konu: "Ödeme sorunu", adet: 980 },
      { konu: "Ürün arızası", adet: 760 },
      { konu: "Hesap / giriş", adet: 520 },
      { konu: "Diğer", adet: 410 },
    ],
  },
  stok: {
    id: "stok",
    label: "Stok durumu",
    domain: "stok",
    shape: "records",
    x: "urun",
    measures: ["stok", "min_stok", "gunluk_satis"],
    rows: [
      { urun: "Kablosuz kulaklık", depo: "İstanbul", stok: 120, min_stok: 300, gunluk_satis: 42 },
      { urun: "Akıllı saat", depo: "Ankara", stok: 640, min_stok: 250, gunluk_satis: 21 },
      { urun: "Kahve makinesi", depo: "İzmir", stok: 85, min_stok: 150, gunluk_satis: 18 },
      { urun: "Koşu ayakkabısı", depo: "İstanbul", stok: 910, min_stok: 400, gunluk_satis: 25 },
      { urun: "Robot süpürge", depo: "Bursa", stok: 60, min_stok: 120, gunluk_satis: 11 },
      { urun: "Tablet", depo: "Ankara", stok: 330, min_stok: 200, gunluk_satis: 9 },
      { urun: "Mont", depo: "İzmir", stok: 1240, min_stok: 300, gunluk_satis: 14 },
    ],
  },
};

// Sütun adlarının ekranda görünen hâlleri
export const LABELS: Record<string, string> = {
  ay: "Ay",
  gelir: "Gelir (bin ₺)",
  hedef: "Hedef (bin ₺)",
  siparis: "Sipariş",
  bolge: "Bölge",
  kategori: "Kategori",
  urun: "Ürün",
  satis_adet: "Satış adedi",
  iade_orani: "İade oranı (%)",
  yeni_musteri: "Yeni müşteri",
  aktif_musteri: "Aktif müşteri",
  kayip_musteri: "Kaybedilen müşteri",
  segment: "Segment",
  musteri: "Müşteri",
  ziyaret: "Ziyaret",
  donusum_orani: "Dönüşüm oranı (%)",
  kaynak: "Kaynak",
  acilan: "Açılan talep",
  cozulen: "Çözülen talep",
  ort_cozum_saat: "Ort. çözüm süresi (sa)",
  konu: "Konu",
  adet: "Adet",
  depo: "Depo",
  stok: "Stok",
  min_stok: "Min. stok",
  gunluk_satis: "Günlük satış",
};

export const label = (key: string) => LABELS[key] ?? key;

/** Bir veri setini, isteğe bağlı olarak son N ay ve ilk N kayıt ile döndürür. */
export function getRows(datasetId: string, opts: { range?: number | null; sortBy?: string | null; limit?: number | null; filter?: string | null } = {}): Row[] {
  const ds = DATASETS[datasetId];
  if (!ds) return [];
  let rows = [...ds.rows];
  if (opts.filter === "dusuk_stok") rows = rows.filter((r) => Number(r.stok) < Number(r.min_stok));
  if (ds.shape === "timeseries" && opts.range) rows = rows.slice(-opts.range);
  if (opts.sortBy) rows.sort((a, b) => Number(b[opts.sortBy!]) - Number(a[opts.sortBy!]));
  if (opts.limit) rows = rows.slice(0, opts.limit);
  return rows;
}

export const fmt = (n: number, format: "number" | "currency" | "percent" | "hours" = "number") => {
  const s = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: format === "percent" || format === "hours" ? 1 : 0 }).format(n);
  if (format === "currency") return `${s} bin ₺`;
  if (format === "percent") return `%${s}`;
  if (format === "hours") return `${s} sa`;
  return s;
};
