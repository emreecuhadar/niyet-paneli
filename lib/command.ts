// KOMUT MODELİ
// "header ekle", "boş bir satır ekle", "satıra 3 kart ekle", "header'ı sil" gibi düzen komutlarını çözer.
// Yeni bileşen üretmez: yalnızca katalogdaki onaylı bileşenlerden seçer, varsayılan (onaylı) içerikle yerleştirir.
// Kullanıcı tırnak içinde bir metin verirse ("Satış Raporu") yalnızca o metin kullanılır.

import type { Domain } from "./data";
import { normalize, KPIS } from "./decision/rule-model";
import { type Block, type MergeReport, allBlocks, emptyReport, makeBlock, removeKey } from "./canvas";

export interface Step {
  action: "ekle" | "sil" | "güncelle" | "atla";
  component: string;
  where: string;
  rule: string;
}

export interface CommandResult {
  blocks: Block[];
  report: MergeReport;
  steps: Step[];
  notes: string[];
}

// Katalogdaki bileşenlerin Türkçe karşılıkları. Sıra önemli: daha özel ifadeler önce.
const WORDS: { type: string; rx: RegExp; tr: string }[] = [
  { type: "Header", rx: /\bheader|\bbaslik\b|ust bilgi|navbar|\bmenu/g, tr: "Header" },
  { type: "Footer", rx: /\bfooter|alt bilgi/g, tr: "Footer" },
  { type: "Row", rx: /\bsatir(?!a\b|in icine|daki|in ici)|\brow\b/g, tr: "Satır" },
  { type: "KpiCard", rx: /\bkpi|gosterge|metrik/g, tr: "KPI kartı" },
  { type: "Card", rx: /\bkart/g, tr: "Kart" },
  { type: "Text", rx: /\bmetin|\byazi\b|\byazi |paragraf|aciklama/g, tr: "Metin" },
  { type: "Button", rx: /\bbuton|\bdugme|\bbutton/g, tr: "Buton" },
  { type: "Image", rx: /\bresim|\bgorsel|\bfotograf|\bfoto\b|\bimage/g, tr: "Görsel" },
  { type: "Divider", rx: /ayirici|divider|yatay cizgi/g, tr: "Ayırıcı" },
  { type: "Spacer", rx: /\bbosluk/g, tr: "Boşluk" },
];

// Yalnızca silmek için tanınan, veri niyetlerinden gelen parçalar
const REMOVE_ONLY: { types: string[]; rx: RegExp; tr: string }[] = [
  { types: ["LineChart", "BarChart", "PieChart"], rx: /grafi[gk]/, tr: "Grafik" },
  { types: ["DataTable"], rx: /tablo/, tr: "Tablo" },
  { types: ["Alert"], rx: /uyari/, tr: "Uyarı" },
  { types: ["Insight"], rx: /\bozet/, tr: "Özet" },
];

const TR: Record<string, string> = Object.fromEntries(WORDS.map((w) => [w.type, w.tr]));
const NUM: Record<string, number> = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6 };
const num = (s: string | undefined) => (s ? (NUM[s] ?? Number(s)) : NaN);

const ADD = /\bekle|\bkoy\b|\bkoyar|olustur|yerlestir|\bgetir|\bilave/;
const REMOVE = /\bsil\b|\bsil |kaldir|\bcikar|yok et/;

// Satıra konabilecek bileşenler (kural)
const ROW_OK = new Set(["Card", "Text", "Button", "Image", "KpiCard"]);

function defaults(type: string, quoted: string | undefined, t: string, canvasTitle: string, domains: Domain[], kpiIndex: number): Record<string, unknown> {
  switch (type) {
    case "Header":
      return { title: quoted ?? canvasTitle, subtitle: null, links: /menu|navbar|baglanti|link/.test(t) ? ["Genel bakış", "Raporlar", "Ayarlar"] : null };
    case "Footer":
      return { text: quoted ?? "© 2026 · Veriler örnek amaçlıdır" };
    case "Row":
      return { columns: 1 };
    case "Text":
      return { text: quoted ?? "Metin alanı. Kendi metnini yazmak için tırnak kullan: metin ekle \"...\"" };
    case "Card":
      return { title: quoted ?? "Kart başlığı", text: "Kısa açıklama" };
    case "Button":
      return { label: quoted ?? "Buton", variant: /ikincil|secondary/.test(t) ? "secondary" : "primary" };
    case "Image":
      return { caption: quoted ?? null };
    case "Divider":
      return {};
    case "Spacer":
      return { size: /buyuk/.test(t) ? "lg" : /kucuk/.test(t) ? "sm" : "md" };
    case "KpiCard": {
      const pool = (domains.length ? domains : (["satis"] as Domain[])).flatMap((d) => KPIS[d]);
      const k = pool[kpiIndex % pool.length];
      return { ...k, range: null };
    }
    default:
      return {};
  }
}

/** Komut değilse null döner; o zaman niyet veri karar modeline gider. */
export function runCommand(intent: string, current: Block[], intentId: number, canvasTitle: string, domains: Domain[]): CommandResult | null {
  const t = normalize(intent);
  const quotes = [...intent.matchAll(/["“”«»]([^"“”«»]+)["“”«»]/g)].map((m) => m[1].trim());
  const isRemove = REMOVE.test(t);
  const isAdd = ADD.test(t) || (!isRemove && /\bbos\b/.test(t));

  // Bileşen anmalarını metindeki sırasıyla bul
  type Mention = { type: string; at: number; count: number; columns?: number };
  const mentions: Mention[] = [];
  for (const w of WORDS) {
    for (const m of t.matchAll(w.rx)) {
      if (w.type === "Card" && /kpi ?$/.test(t.slice(0, m.index))) continue; // "kpi kartı" → KPI
      const before = t.slice(0, m.index);
      const c = before.match(/(\d+|bir|iki|uc|dort|bes|alti)(?: tane| adet)?(?: bos)? $/);
      const cols = w.type === "Row" ? t.match(/(\d+|iki|uc|dort) sutun/) : null;
      mentions.push({ type: w.type, at: m.index!, count: Math.min(8, num(c?.[1]) || 1), columns: cols ? Math.min(4, num(cols[1])) : undefined });
    }
  }
  mentions.sort((a, b) => a.at - b.at);
  // Header ve Footer tekil: aynı cümlede iki kez anılsa da (ör. "başlık" + "menülü") bir kez sayılır
  for (const single of ["Header", "Footer"]) {
    const first = mentions.findIndex((m) => m.type === single);
    for (let i = mentions.length - 1; i > first; i--) if (first !== -1 && mentions[i].type === single) mentions.splice(i, 1);
  }

  // Silme komutları veri parçalarını da hedefleyebilir
  if (isRemove) {
    const targets: { types: string[]; tr: string }[] = [
      ...mentions.map((m) => ({ types: m.type === "KpiCard" ? ["KpiCard"] : [m.type], tr: TR[m.type] })),
      ...REMOVE_ONLY.filter((r) => r.rx.test(t)).map((r) => ({ types: r.types, tr: r.tr })),
    ];
    if (!targets.length) return null;
    const all = /\btum|\bhepsi|\bhepsini|butun/.test(t);
    let blocks = current;
    const report = emptyReport();
    const steps: Step[] = [];
    for (const tg of targets) {
      const found = allBlocks(blocks).filter((b) => tg.types.includes(b.type) && !b.props.auto);
      if (!found.length) {
        steps.push({ action: "atla", component: tg.tr, where: "—", rule: "Tuvalde bu bileşen yok" });
        continue;
      }
      const victims = all ? found : [found[found.length - 1]];
      for (const v of victims) {
        blocks = removeKey(blocks, v.key);
        report.removed.push(v);
      }
      const single = found.length === 1;
      steps.push({
        action: "sil",
        component: `${victims.length > 1 ? `${victims.length} ` : ""}${tg.tr}`,
        where: all ? "tümü" : single ? "tuvaldeki tek örnek" : "en son eklenen",
        rule: all ? "\"tüm/hepsi\" dendiği için hepsi silindi" : single ? "Tuvalde bundan yalnızca bir tane vardı" : "Hangisi olduğu belirtilmediğinde en son eklenen silinir",
      });
    }
    return { blocks, report, steps, notes: [] };
  }

  if (!isAdd || !mentions.length) return null;

  // Hedef: bir satırın içi mi?
  const rowTarget = t.match(/(\d+|ilk|ikinci|ucuncu|dorduncu|son)?\s?satir(?:a\b|in icine|in ici)/) ?? (/\bicine\b/.test(t) ? ["icine", "son"] : null);
  let blocks: Block[] = current.map((b) => ({ ...b, children: b.children ? [...b.children] : undefined }));
  const report = emptyReport();
  const steps: Step[] = [];
  const notes: string[] = [];
  let qi = 0;
  let kpiIndex = 0;

  const userRows = () => blocks.filter((b) => b.type === "Row" && !b.props.auto);

  for (const m of mentions) {
    const tr = TR[m.type];
    for (let i = 0; i < m.count; i++) {
      const quoted = quotes[qi];
      const usesText = ["Header", "Footer", "Text", "Card", "Button", "Image"].includes(m.type);
      if (usesText && quoted) qi++;

      if (rowTarget && (m.type === "Header" || m.type === "Footer" || m.type === "Row")) {
        steps.push({ action: "atla", component: tr, where: "satır", rule: `${tr} bir satırın içine konamaz` });
        break;
      }
      // Kural: Header ve Footer tektir
      if (m.type === "Header" || m.type === "Footer") {
        const ex = blocks.find((b) => b.type === m.type);
        const props = defaults(m.type, quoted, t, canvasTitle, domains, 0);
        if (ex) {
          if (quoted) {
            const nb = { ...ex, intentId, props };
            blocks = blocks.map((b) => (b === ex ? nb : b));
            report.updated.push(nb);
            steps.push({ action: "güncelle", component: tr, where: m.type === "Header" ? "en üst" : "en alt", rule: `${tr} sayfada tek olur; yenisi eklenmedi, metni güncellendi` });
          } else {
            report.skipped++;
            steps.push({ action: "atla", component: tr, where: "—", rule: `${tr} sayfada tek olur ve zaten var` });
          }
          break;
        }
        const nb = makeBlock(m.type, props, intentId);
        blocks = m.type === "Header" ? [nb, ...blocks] : [...blocks, nb];
        report.added.push(nb);
        steps.push({ action: "ekle", component: tr, where: m.type === "Header" ? "en üst" : "en alt", rule: `${tr} her zaman ${m.type === "Header" ? "en üstte" : "en altta"} durur` });
        break;
      }

      const props = m.type === "KpiCard" ? defaults(m.type, quoted, t, canvasTitle, domains, kpiIndex++) : defaults(m.type, quoted, t, canvasTitle, domains, 0);
      if (m.type === "Row" && m.columns) props.columns = m.columns;
      if (m.type === "Card" && !quoted) props.title = `Kart ${allBlocks(blocks).filter((x) => x.type === "Card").length + 1}`;

      // Satırın içine ekleme
      if (rowTarget) {
        if (!ROW_OK.has(m.type)) {
          steps.push({ action: "atla", component: tr, where: "satır", rule: `${tr} bir satırın içine konamaz` });
          continue;
        }
        const rows = userRows();
        const which = rowTarget[1];
        const idx = which === "ilk" ? 0 : which === "ikinci" ? 1 : which === "ucuncu" ? 2 : which === "dorduncu" ? 3 : /^\d+$/.test(which ?? "") ? Number(which) - 1 : rows.length - 1;
        let row = rows[idx];
        if (!row) {
          // Hedef satır yoksa yeni bir satır aç
          row = makeBlock("Row", { columns: 1 }, intentId, []);
          blocks = [...blocks, row];
          report.added.push(row);
          steps.push({ action: "ekle", component: "Satır", where: "sona", rule: "Hedef satır yoktu; içine koymak için yeni bir satır açıldı" });
        }
        if (row.children!.length >= 4) {
          steps.push({ action: "atla", component: tr, where: `${userRows().indexOf(row) + 1}. satır`, rule: "Bir satır en fazla 4 sütun olabilir" });
          continue;
        }
        const nb = makeBlock(m.type, props, intentId);
        row.children = [...row.children!, nb];
        row.props = { ...row.props, columns: Math.max(Number(row.props.columns), row.children.length) };
        report.added.push(nb);
        steps.push({ action: "ekle", component: tr, where: `${userRows().indexOf(row) + 1}. satır`, rule: row.children.length > 1 ? "Satır doluysa sütun sayısı otomatik artar (en fazla 4)" : "Satırın ilk hücresine yerleşti" });
        continue;
      }

      // Üst seviyeye ekleme
      const nb = makeBlock(m.type, props, intentId, m.type === "Row" ? [] : undefined);
      const top = /en uste|\bbasa\b|en basa|yukari/.test(t);
      if (top) {
        const h = blocks.findIndex((b) => b.type !== "Header");
        blocks = h === -1 ? [...blocks, nb] : [...blocks.slice(0, h), nb, ...blocks.slice(h)];
      } else blocks = [...blocks, nb];
      report.added.push(nb);
      steps.push({
        action: "ekle",
        component: m.type === "Row" ? `${/\bbos\b/.test(t) ? "Boş satır" : "Satır"}${m.columns ? ` (${m.columns} sütun)` : ""}` : tr,
        where: top ? "en üst (header'ın altı)" : "sona",
        rule: m.type === "Row" ? "Satır boş eklenir; içine \"satıra kart ekle\" gibi komutlarla bileşen konur" : top ? "\"En üste\" dendi; Header her zaman en üstte kaldığı için hemen altına yerleşti" : "Konum belirtilmediği için sona eklendi",
      });
    }
  }
  if (quotes.length > qi) notes.push(`Kullanılmayan tırnaklı metin: "${quotes.slice(qi).join("\", \"")}"`);
  return { blocks, report, steps, notes };
}
