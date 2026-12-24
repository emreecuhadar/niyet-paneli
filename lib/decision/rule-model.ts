// KURAL TABANLI KARAR MODELİ
// API anahtarı gerektirmez, her kararı gerekçesiyle birlikte açıklar.
// Akış: intent → sinyaller → hangi veri? → hangi bileşen? → JSON spec
// Aynı DecisionModel arayüzünü uygulayan bir LLM modeli (llm-model.ts) bunun yerine takılabilir.

import type { Spec } from "@json-render/core";
import { catalog } from "../catalog";
import { DATASETS, type Dataset, type Domain, getRows, label } from "../data";
import type { Analysis, Candidate, Decision, DecisionModel, DecisionResult, Signals } from "./types";

// ---------- 1. Metni normalleştir (Türkçe karakterler, büyük/küçük harf) ----------
export function normalize(text: string): string {
  return text
    .toLocaleLowerCase("tr")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i")
    .replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- 2. Sözlükler ----------
const DOMAIN_WORDS: Record<Domain, RegExp[]> = {
  satis: [/satis/, /gelir/, /ciro/, /siparis/, /hasilat/, /hedef/, /kazanc/],
  urun: [/urun/, /iade/, /en cok satan/],
  musteri: [/musteri(?! (destegi|hizmet))/, /churn/, /kayip/, /segment/, /uye/, /kullanici/],
  web: [/\bweb/, /\bsite/, /trafik/, /ziyaret/, /donusum/, /kaynak/],
  destek: [/deste[kg]/, /musteri hizmet/, /tale[pb]/, /ticket/, /sikayet/, /cozum/, /cagri/],
  stok: [/stok/, /envanter/, /depo/, /tuken/],
};

const ANALYSIS_WORDS: Record<Analysis, RegExp[]> = {
  trend: [/trend/, /zaman/, /gelisim/, /degisim/, /artis/, /azalis/, /ay ay/, /aylik/, /buyume/, /seyir/, /nasil git/, /son \d+ ay/, /yil boyunca/],
  compare: [/karsilastir/, /kiyas/, /\bgore\b/, /bazinda/, /\bvs\b/, /farki/],
  share: [/dagilim/, /\bpay/, /yuzde/, /(?<!donusum |iade )\boran/],
  rank: [/en cok/, /en az/, /en iyi/, /en kotu/, /\btop\s?\d*/, /\bilk \d+/, /sirala/, /lider/, /en yuksek/, /en dusuk/],
  summary: [/ozet/, /genel/, /\bkpi/, /toplam/, /durum/, /bakis/, /performans/],
  detail: [/liste/, /detay/, /tablo/, /kayit/, /\btum/, /hepsi/],
  alert: [/kritik/, /uyari/, /\brisk/, /dusuk stok/, /tuken/, /alarm/, /sorun/, /azalan/, /geride kal/],
};

// "bölgelere göre" gibi boyut kelimeleri hangi veri setini işaret ediyor
const DIMENSIONS: { word: RegExp; dim: string; dataset: string }[] = [
  { word: /bolge/, dim: "bolge", dataset: "satis_bolge" },
  { word: /kategori/, dim: "kategori", dataset: "satis_kategori" },
  { word: /kaynak|kanal/, dim: "kaynak", dataset: "web_kaynak" },
  { word: /segment/, dim: "segment", dataset: "musteri_segment" },
  { word: /konu/, dim: "konu", dataset: "destek_konu" },
];

// Kullanıcının adını andığı ölçüler (hangi seriyi çizeceğimizi belirler)
const MEASURE_WORDS: { word: RegExp; measure: string; dataset: string }[] = [
  { word: /donusum/, measure: "donusum_orani", dataset: "web_aylik" },
  { word: /iade/, measure: "iade_orani", dataset: "urunler" },
  { word: /cozum sure|cozum zaman|ne kadar surede/, measure: "ort_cozum_saat", dataset: "destek_aylik" },
  { word: /kayip|churn/, measure: "kayip_musteri", dataset: "musteri_aylik" },
  { word: /yeni musteri/, measure: "yeni_musteri", dataset: "musteri_aylik" },
  { word: /siparis/, measure: "siparis", dataset: "satis_aylik" },
  { word: /hedef/, measure: "hedef", dataset: "satis_aylik" },
];

// Veri seti başına varsayılan seriler ve KPI tanımları
const DEFAULT_SERIES: Record<string, string[]> = {
  satis_aylik: ["gelir", "hedef"],
  musteri_aylik: ["yeni_musteri", "kayip_musteri"],
  web_aylik: ["ziyaret"],
  destek_aylik: ["acilan", "cozulen"],
};

const DEFAULT_MEASURE: Record<string, string> = {
  urunler: "gelir",
  stok: "stok",
};

const TABLE_COLUMNS: Record<string, string[]> = {
  urunler: ["urun", "kategori", "satis_adet", "gelir", "iade_orani"],
  stok: ["urun", "depo", "stok", "min_stok", "gunluk_satis"],
};

export type Kpi = { label: string; dataset: string; measure: string; agg: "sum" | "last" | "avg"; format: "number" | "currency" | "percent" | "hours" };
export const KPIS: Record<Domain, Kpi[]> = {
  satis: [
    { label: "Toplam gelir", dataset: "satis_aylik", measure: "gelir", agg: "sum", format: "currency" },
    { label: "Sipariş sayısı", dataset: "satis_aylik", measure: "siparis", agg: "sum", format: "number" },
  ],
  urun: [
    { label: "Satılan ürün", dataset: "urunler", measure: "satis_adet", agg: "sum", format: "number" },
    { label: "Ort. iade oranı", dataset: "urunler", measure: "iade_orani", agg: "avg", format: "percent" },
  ],
  musteri: [
    { label: "Aktif müşteri", dataset: "musteri_aylik", measure: "aktif_musteri", agg: "last", format: "number" },
    { label: "Yeni müşteri", dataset: "musteri_aylik", measure: "yeni_musteri", agg: "sum", format: "number" },
  ],
  web: [
    { label: "Toplam ziyaret", dataset: "web_aylik", measure: "ziyaret", agg: "sum", format: "number" },
    { label: "Ort. dönüşüm", dataset: "web_aylik", measure: "donusum_orani", agg: "avg", format: "percent" },
  ],
  destek: [
    { label: "Açılan talep", dataset: "destek_aylik", measure: "acilan", agg: "sum", format: "number" },
    { label: "Ort. çözüm süresi", dataset: "destek_aylik", measure: "ort_cozum_saat", agg: "avg", format: "hours" },
  ],
  stok: [
    { label: "Toplam stok", dataset: "stok", measure: "stok", agg: "sum", format: "number" },
    { label: "Günlük satış", dataset: "stok", measure: "gunluk_satis", agg: "sum", format: "number" },
  ],
};

const DOMAIN_TITLE: Record<Domain, string> = {
  satis: "Satış", urun: "Ürün", musteri: "Müşteri", web: "Web trafiği", destek: "Müşteri desteği", stok: "Stok",
};

// ---------- 3. Sinyalleri çıkar ----------
export function extractSignals(intent: string): Signals {
  const t = normalize(intent);
  const hitsOf = (rx: RegExp[]) => rx.flatMap((r) => (t.match(r)?.[0] ? [t.match(r)![0].trim()] : []));

  const domains = (Object.keys(DOMAIN_WORDS) as Domain[])
    .map((domain) => ({ domain, hits: hitsOf(DOMAIN_WORDS[domain]) }))
    .filter((d) => d.hits.length > 0)
    .sort((a, b) => b.hits.length - a.hits.length);

  const analyses = (Object.keys(ANALYSIS_WORDS) as Analysis[])
    .map((type) => ({ type, hits: hitsOf(ANALYSIS_WORDS[type]) }))
    .filter((a) => a.hits.length > 0);

  let range: number | null = null;
  const m = t.match(/son (\d+) ay/) ?? t.match(/(\d+) aylik/);
  if (m) range = Math.min(12, Math.max(2, Number(m[1])));
  else if (/ceyrek/.test(t)) range = 3;
  else if (/yarim yil|alti ay/.test(t)) range = 6;
  else if (/bu yil|yillik|12 ay/.test(t)) range = 12;

  let topN: number | null = null;
  const n = t.match(/(?:ilk|top|en (?:cok|iyi|fazla|yuksek)(?: satan)?) ?(\d+)/) ?? t.match(/(\d+) (?:urun|kalem)/);
  if (n) topN = Math.min(10, Math.max(1, Number(n[1])));

  const dimensions = DIMENSIONS.filter((d) => d.word.test(t)).map((d) => d.dim);
  const measures = MEASURE_WORDS.filter((mw) => mw.word.test(t)).map((mw) => mw.measure);

  return { normalized: t, domains, analyses, range, topN, dimensions, measures, defaulted: analyses.length === 0 };
}

// ---------- 4. Bileşen uygunluk kuralları (karar modelinin kalbi) ----------
function fit(component: string, ds: Dataset, A: Set<Analysis>, defaulted: boolean): Candidate {
  const has = (a: Analysis) => (A.has(a) ? 1 : 0);
  const n = ds.rows.length;
  switch (component) {
    case "LineChart":
      if (ds.shape !== "timeseries") return { component, score: 0, blocked: "Veri zaman serisi değil, çizgi grafik anlamsız olur" };
      return { component, score: 3 * has("trend") + 1 * has("summary") + (defaulted ? 2 : 0) + 0.5 };
    case "BarChart":
      if (ds.shape === "timeseries") return { component, score: 1 * has("compare") };
      if (ds.shape === "category") return { component, score: 3 * has("compare") + 2 * has("rank") + 1.5 };
      return { component, score: 3 * has("rank") + 2 * has("compare") + 1 };
    case "PieChart":
      if (ds.shape !== "category") return { component, score: 0, blocked: "Pasta grafik yalnızca bir bütünün kategorilere dağılımı için uygun" };
      if (n > 6) return { component, score: 0, blocked: `${n} kategori var; 6'dan fazla dilim okunmaz` };
      return { component, score: 5 * has("share") + 0.5 };
    case "DataTable":
      return { component, score: 4 * has("detail") + (ds.shape === "records" ? 2 * has("alert") + 1 * has("rank") + 0.5 : 0) + 0.3 };
    default:
      return { component, score: 0 };
  }
}

const RULE_TEXT: Record<string, string> = {
  LineChart: "zaman içindeki değişim → çizgi grafik",
  BarChart: "kategorileri karşılaştırma / sıralama → bar grafik",
  PieChart: "bütünün parçalara dağılımı → pasta grafik",
  DataTable: "satır satır ayrıntı → tablo",
};

// ---------- 5. Modeli çalıştır ----------
export const ruleModel: DecisionModel = {
  name: "Kural tabanlı karar modeli",
  async decide(intent: string): Promise<DecisionResult> {
    const S = extractSignals(intent);
    const notes: string[] = [];
    const A = new Set(S.analyses.map((a) => a.type));
    if (S.defaulted) notes.push("Analiz türü belirtilmedi; 'genel bakış' (özet + trend) varsayıldı.");

    let domains = S.domains.map((d) => d.domain);
    // "ürün" kelimesi tek başına geçiyorsa ve başka bir konu varsa (ör. "kritik stoktaki ürünler"), ayrı bir konu sayılmaz
    const urun = S.domains.find((d) => d.domain === "urun");
    if (urun && domains.length > 1 && urun.hits.every((h) => h === "urun")) {
      domains = domains.filter((d) => d !== "urun");
      notes.push("\"Ürün\" kelimesi burada ayrı bir konu değil, diğer konunun nesnesi olarak yorumlandı.");
    }
    if (domains.length === 0) {
      domains = ["satis"];
      notes.push("Konu tanınamadı; varsayılan olarak satış verisi kullanıldı.");
    }
    domains = domains.slice(0, 2); // bir dashboard en fazla iki konuyu iyi anlatır

    // --- 5a. Hangi veri setleri? ---
    const dsScores = Object.values(DATASETS)
      .filter((ds) => domains.includes(ds.domain) || DIMENSIONS.some((d) => S.dimensions.includes(d.dim) && d.dataset === ds.id))
      .map((ds) => {
        const reasons: string[] = [];
        let rel = 0;
        if (domains.includes(ds.domain)) { rel += 2; reasons.push(`"${DOMAIN_TITLE[ds.domain]}" konusu istendi`); }
        const dim = DIMENSIONS.find((d) => d.dataset === ds.id && S.dimensions.includes(d.dim));
        if (dim) { rel += 3; reasons.push(`"${label(dim.dim).toLocaleLowerCase("tr")}" kırılımı istendi`); }
        const ms = MEASURE_WORDS.filter((m) => m.dataset === ds.id && S.measures.includes(m.measure));
        if (ms.length) { rel += 2; reasons.push(`${ms.map((m) => `"${label(m.measure)}"`).join(", ")} ölçüsü anıldı`); }
        if (ds.shape === "timeseries" && (A.has("trend") || A.has("summary") || S.defaulted || S.range)) { rel += 1; reasons.push("zaman boyutu isteniyor"); }
        if (ds.shape === "category" && S.dimensions.length === 0 && (A.has("share") || A.has("compare") || A.has("summary") || S.defaulted)) { rel += 1; reasons.push(A.has("share") || A.has("compare") ? "dağılım/karşılaştırma isteniyor" : "genel bakışa bir kırılım ekleniyor"); }
        if (ds.shape === "records" && (A.has("rank") || A.has("detail") || A.has("alert"))) { rel += 2; reasons.push("sıralama/ayrıntı isteniyor"); }
        return { ds, rel, reasons };
      })
      .sort((a, b) => b.rel - a.rel);

    const picked = dsScores.filter((d) => d.rel >= 3).slice(0, 4);
    if (picked.length === 0 && dsScores[0]) picked.push(dsScores[0]);

    // --- 5b. Her veri seti için hangi bileşen? ---
    const decisions: Decision[] = [];
    const elements: Spec["elements"] = {};
    const chartKeys: string[] = [];
    const wideKeys: string[] = [];
    let id = 0;
    const key = (p: string) => `${p}-${++id}`;

    for (const { ds, rel, reasons } of picked) {
      const cands = ["LineChart", "BarChart", "PieChart", "DataTable"].map((c) => fit(c, ds, A, S.defaulted)).sort((a, b) => b.score - a.score);
      const usable = cands.filter((c) => !c.blocked && c.score > 0);
      const chosen = usable.slice(0, 1);
      // Kayıt tipi veride sıralama + ayrıntı birlikte istenirse hem grafik hem tablo
      if (usable[1] && usable[1].score >= 3 && ds.shape === "records") chosen.push(usable[1]);
      if (chosen.length === 0) continue;

      const why = [...reasons, ...chosen.map((c) => `Kural: ${RULE_TEXT[c.component]}`)];
      // Pasta istendi ama elendiyse bunu açıkça söyle
      const pie = cands.find((c) => c.component === "PieChart");
      if (A.has("share") && ds.shape === "category" && pie?.blocked) why.push(`Pasta grafik elendi: ${pie.blocked}`);

      decisions.push({ dataset: ds.id, datasetLabel: ds.label, relevance: rel, chosen: chosen.map((c) => c.component), reasons: why, candidates: cands });

      const userMeasures = S.measures.filter((m) => ds.measures.includes(m));
      for (const c of chosen) {
        const k = key(c.component.toLowerCase());
        if (c.component === "LineChart") {
          const series = userMeasures.length ? userMeasures : DEFAULT_SERIES[ds.id] ?? [ds.measures[0]];
          elements[k] = { type: "LineChart", props: { title: ds.label, dataset: ds.id, series, range: S.range }, children: [] };
          chartKeys.push(k);
        } else if (c.component === "BarChart") {
          const measure = userMeasures[0] ?? DEFAULT_MEASURE[ds.id] ?? ds.measures[0];
          const isRank = A.has("rank") || ds.shape === "records";
          const limit = ds.shape === "records" ? S.topN ?? 5 : null;
          const title = ds.shape === "records" ? `En yüksek ${limit}: ${label(measure).toLocaleLowerCase("tr")}` : ds.label;
          elements[k] = { type: "BarChart", props: { title, dataset: ds.id, measure, horizontal: isRank, limit }, children: [] };
          chartKeys.push(k);
        } else if (c.component === "PieChart") {
          elements[k] = { type: "PieChart", props: { title: ds.label, dataset: ds.id, measure: ds.measures[0] }, children: [] };
          chartKeys.push(k);
        } else if (c.component === "DataTable") {
          const lowStock = ds.id === "stok" && A.has("alert");
          const sortBy = userMeasures[0] ?? DEFAULT_MEASURE[ds.id] ?? null;
          elements[k] = {
            type: "DataTable",
            props: {
              title: lowStock ? "Kritik seviyedeki ürünler" : ds.label,
              dataset: ds.id,
              columns: TABLE_COLUMNS[ds.id] ?? [ds.x, ...ds.measures],
              sortBy: lowStock ? null : sortBy,
              limit: S.topN,
              filter: lowStock ? "dusuk_stok" : null,
            },
            children: [],
          };
          wideKeys.push(k);
        }
      }
    }

    // --- 5c. KPI kartları ---
    const kpiKeys: string[] = [];
    const wantKpi = A.has("summary") || S.defaulted || A.has("trend");
    if (wantKpi) {
      for (const d of domains) for (const kpi of KPIS[d]) {
        if (kpiKeys.length >= 4) break;
        const k = key("kpi");
        const isSeries = DATASETS[kpi.dataset].shape === "timeseries";
        elements[k] = { type: "KpiCard", props: { ...kpi, range: isSeries ? S.range : null }, children: [] };
        kpiKeys.push(k);
      }
      notes.push(`Üst satıra ${kpiKeys.length} KPI kartı eklendi (özet/trend istendiği için).`);
    } else {
      notes.push("KPI kartları eklenmedi: özet istenmedi, ayrıntıya odaklanıldı.");
    }

    // --- 5d. Uyarılar: yalnızca veride gerçek bir risk varsa ---
    const alertKeys: string[] = [];
    if (domains.includes("stok")) {
      const low = getRows("stok", { filter: "dusuk_stok" });
      if (low.length) {
        const k = key("alert");
        elements[k] = { type: "Alert", props: { tone: "warning", title: `${low.length} ürün minimum stokun altında`, message: low.map((r) => r.urun).join(", ") }, children: [] };
        alertKeys.push(k);
      }
    }
    if (domains.includes("satis") && (A.has("alert") || A.has("summary") || S.defaulted)) {
      const rows = getRows("satis_aylik", { range: S.range });
      const miss = rows.filter((r) => Number(r.gelir) < Number(r.hedef));
      if (miss.length) {
        const k = key("alert");
        elements[k] = { type: "Alert", props: { tone: "info", title: `${miss.length} ayda gelir hedefin altında kaldı`, message: miss.map((r) => r.ay).join(", ") }, children: [] };
        alertKeys.push(k);
      }
    }
    if (domains.includes("destek")) {
      const last = getRows("destek_aylik").at(-1)!;
      if (Number(last.acilan) > Number(last.cozulen)) {
        const k = key("alert");
        elements[k] = { type: "Alert", props: { tone: "warning", title: "Talepler çözülenden hızlı birikiyor", message: `Son ay ${last.acilan} talep açıldı, ${last.cozulen} çözüldü.` }, children: [] };
        alertKeys.push(k);
      }
    }

    // --- 5e. Bir cümlelik özet ---
    const insightKey = key("insight");
    elements[insightKey] = { type: "Insight", props: { text: buildInsight(domains, S.range) }, children: [] };

    // --- 5f. Yerleşim: Page → özet → uyarılar → KPI → grafikler → tablolar ---
    const rootChildren = [insightKey, ...alertKeys];
    if (kpiKeys.length) {
      const g = key("grid");
      elements[g] = { type: "Grid", props: { columns: Math.min(4, kpiKeys.length), title: null }, children: kpiKeys };
      rootChildren.push(g);
    }
    if (chartKeys.length) {
      const g = key("grid");
      elements[g] = { type: "Grid", props: { columns: chartKeys.length === 1 ? 1 : 2, title: null }, children: chartKeys };
      rootChildren.push(g);
    }
    rootChildren.push(...wideKeys);

    const title = domains.map((d) => DOMAIN_TITLE[d]).join(" ve ") + " dashboard'u";
    const subtitle = S.range ? `Son ${S.range} ay` : "Son 12 ay";
    elements["page"] = { type: "Page", props: { title, subtitle }, children: rootChildren };

    const spec: Spec = { root: "page", elements };

    // Katalog doğrulaması: model katalog dışına çıkamaz
    const v = catalog.validate(spec);
    if (!v.success) notes.push("Uyarı: üretilen spec katalog şemasına uymadı.");

    return { spec, signals: S, decisions, notes, model: this.name };
  },
};

function pct(a: number, b: number) {
  return Math.round(((b - a) / a) * 100);
}

export function buildInsight(domains: Domain[], range: number | null): string {
  const r = range ?? 12;
  const parts: string[] = [];
  for (const d of domains) {
    if (d === "satis") {
      const rows = getRows("satis_aylik", { range: r });
      const ch = pct(Number(rows[0].gelir), Number(rows.at(-1)!.gelir));
      const top = getRows("satis_bolge", { sortBy: "gelir", limit: 1 })[0];
      parts.push(`Gelir son ${r} ayda %${Math.abs(ch)} ${ch >= 0 ? "arttı" : "azaldı"}; en güçlü bölge ${top.bolge}.`);
    } else if (d === "urun") {
      const top = getRows("urunler", { sortBy: "gelir", limit: 1 })[0];
      const worst = getRows("urunler", { sortBy: "iade_orani", limit: 1 })[0];
      parts.push(`En çok gelir getiren ürün ${top.urun}; en yüksek iade oranı ${worst.urun} ürününde (%${worst.iade_orani}).`);
    } else if (d === "musteri") {
      const rows = getRows("musteri_aylik", { range: r });
      parts.push(`Aktif müşteri sayısı son ${r} ayda %${pct(Number(rows[0].aktif_musteri), Number(rows.at(-1)!.aktif_musteri))} büyüdü.`);
    } else if (d === "web") {
      const rows = getRows("web_aylik", { range: r });
      const src = getRows("web_kaynak", { sortBy: "ziyaret", limit: 1 })[0];
      parts.push(`Ziyaretler son ${r} ayda %${pct(Number(rows[0].ziyaret), Number(rows.at(-1)!.ziyaret))} arttı; trafiğin en büyük kaynağı ${src.kaynak.toString().toLocaleLowerCase("tr")}.`);
    } else if (d === "destek") {
      const rows = getRows("destek_aylik", { range: r });
      const top = getRows("destek_konu", { sortBy: "adet", limit: 1 })[0];
      parts.push(`Ortalama çözüm süresi ${rows[0].ort_cozum_saat} saatten ${rows.at(-1)!.ort_cozum_saat} saate indi; en sık konu "${top.konu}".`);
    } else if (d === "stok") {
      const low = getRows("stok", { filter: "dusuk_stok" });
      parts.push(`${low.length} ürün minimum stok seviyesinin altında.`);
    }
  }
  return parts.join(" ");
}
