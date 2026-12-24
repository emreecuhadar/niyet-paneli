// TUVAL
// Tuval, onaylı bileşenlerden oluşan bir parça listesidir. Bazı parçalar (Row) içinde başka parçalar taşır.
//
// İki yoldan parça gelir:
//   1) Veri niyetleri ("satış trendi") → karar modeli bir spec üretir → merge() parçalara ayırıp ekler/günceller
//   2) Düzen komutları ("header ekle", "satıra 3 kart ekle") → command.ts doğrudan parça ekler/siler
//
// Her parçanın bir "kimliği" var (ör. "line:satis_aylik:gelir,hedef"):
//   - Tuvalde aynı kimlik yoksa → EKLENİR
//   - Aynı kimlik var ama ayarları farklıysa → yerinde GÜNCELLENİR
//   - Birebir aynısı varsa → ATLANIR

import type { Spec } from "@json-render/core";
import { DATASETS, type Domain } from "./data";
import { buildInsight } from "./decision/rule-model";

type Elements = Spec["elements"];
type El = Elements[string];

export interface Block {
  key: string;
  type: string;
  props: Record<string, unknown>;
  intentId: number;
  identity: string;
  children?: Block[]; // yalnızca Row
}

export interface MergeReport {
  added: Block[];
  updated: Block[];
  removed: Block[];
  skipped: number;
}

export const emptyReport = (): MergeReport => ({ added: [], updated: [], removed: [], skipped: 0 });

const HALF = new Set(["LineChart", "BarChart", "PieChart"]);
export const isHalf = (b: Block) => HALF.has(b.type);

let uid = 0;
export function makeBlock(type: string, props: Record<string, unknown>, intentId: number, children?: Block[]): Block {
  const b: Block = { key: `n${intentId}-${type.toLowerCase()}-${++uid}`, type, props, intentId, identity: "", children };
  b.identity = identity(b);
  return b;
}

function identity(b: { type: string; props: Record<string, unknown>; key: string }): string {
  const p = b.props;
  switch (b.type) {
    case "Insight": return "insight";
    case "KpiCard": return `kpi:${p.label}`;
    case "LineChart": return `line:${p.dataset}:${[...(p.series as string[])].sort()}`;
    case "BarChart": return `bar:${p.dataset}:${p.measure}`;
    case "PieChart": return `pie:${p.dataset}:${p.measure}`;
    case "DataTable": return `table:${p.dataset}:${p.filter ?? ""}`;
    case "Alert": return `alert:${String(p.title).replace(/\d+/g, "#")}`;
    case "Header": return "header";
    case "Footer": return "footer";
    default: return b.key; // düzen parçaları kendine özgüdür; aynısından birden fazla olabilir
  }
}

const sigOf = (b: Block) => JSON.stringify(b.props);

/** Tüm parçaları (satır içindekiler dahil) düz liste olarak verir. */
export function allBlocks(blocks: Block[]): Block[] {
  return blocks.flatMap((b) => [b, ...(b.children ?? [])]);
}

/** Bir anahtara sahip parçayı nerede olursa olsun kaldırır. */
export function removeKey(blocks: Block[], key: string): Block[] {
  return blocks
    .filter((b) => b.key !== key)
    .map((b) => (b.children ? { ...b, children: b.children.filter((c) => c.key !== key) } : b))
    .filter((b) => !(b.props.auto && b.children && b.children.length === 0)); // içi boşalan otomatik KPI satırı kalmasın
}

/** Karar modelinin spec'ini parçalara ayırır (Page ve Grid açılır). */
function flatten(spec: Spec): El[] {
  const out: El[] = [];
  const walk = (k: string) => {
    const el = spec.elements[k];
    if (!el) return;
    if (el.type === "Page" || el.type === "Grid") (el.children ?? []).forEach(walk);
    else out.push(el);
  };
  walk(spec.root);
  return out;
}

/** Veri niyetinden gelen spec'i tuvale yerleştirir. */
export function merge(spec: Spec, intentId: number, current: Block[]): { blocks: Block[]; report: MergeReport } {
  let blocks: Block[] = current.map((b) => ({ ...b, children: b.children ? [...b.children] : undefined }));
  const report = emptyReport();
  const hasInsight = blocks.some((b) => b.type === "Insight");

  const upsert = (list: Block[], nb: Block): Block[] => {
    const i = list.findIndex((b) => b.identity === nb.identity);
    if (i === -1) {
      report.added.push(nb);
      return [...list, nb];
    }
    if (sigOf(list[i]) === sigOf(nb)) {
      report.skipped++;
      return list;
    }
    report.updated.push(nb);
    return list.map((b, j) => (j === i ? nb : b));
  };

  for (const el of flatten(spec)) {
    const props = el.props as Record<string, unknown>;
    if (el.type === "Insight" && hasInsight) continue; // özet cümlesi yalnızca tuval boşken eklenir
    const nb = makeBlock(el.type, props, intentId);

    if (el.type === "KpiCard") {
      // KPI'lar tek bir otomatik KPI satırında toplanır
      let row: Block | undefined = blocks.find((b) => b.type === "Row" && b.props.auto);
      if (!row) {
        row = makeBlock("Row", { columns: 1, auto: true }, intentId, []);
        blocks = [...blocks, row]; // ilk KPI geldiği yerde, niyetin diğer parçalarıyla aynı sırada
      }
      const existing = allBlocks(blocks).find((b) => b.identity === nb.identity);
      if (existing && !(row as Block).children!.includes(existing)) {
        report.skipped++;
        continue;
      }
      const r: Block = row;
      r.children = upsert(r.children!, nb);
      r.props = { ...r.props, columns: Math.min(4, r.children.length) };
      continue;
    }
    blocks = upsert(blocks, nb);
  }
  return { blocks, report };
}

/**
 * Konu belirtmeyen ama dönem içeren niyetler ("son 3 ay olsun") tuvaldeki parçaları düzenler:
 * dönemi olan her parçanın dönemi güncellenir, yeni parça eklenmez.
 */
export function applyRange(current: Block[], range: number, intentId: number): { blocks: Block[]; report: MergeReport } {
  const report = emptyReport();
  const domains = [...new Set(allBlocks(current).map((x) => DATASETS[String(x.props.dataset)]?.domain).filter(Boolean))].slice(0, 2) as Domain[];
  const fix = (b: Block): Block => {
    if (b.children) return { ...b, children: b.children.map(fix) };
    const p = b.props;
    if (b.type === "Insight") {
      const text = buildInsight(domains.length ? domains : ["satis"], range);
      if (text === p.text) return b;
      const nb = { ...b, intentId, props: { text } };
      report.updated.push(nb);
      return nb;
    }
    if (!("range" in p) || p.range === range) return b;
    if (b.type === "KpiCard" && !String(p.dataset).endsWith("_aylik")) return b;
    const nb = { ...b, intentId, props: { ...p, range } };
    report.updated.push(nb);
    return nb;
  };
  return { blocks: current.map(fix), report };
}

/** Header en üstte, Footer en altta; diğerleri eklenme sırasıyla. */
export function ordered(blocks: Block[]): Block[] {
  return [...blocks.filter((b) => b.type === "Header"), ...blocks.filter((b) => b.type !== "Header" && b.type !== "Footer"), ...blocks.filter((b) => b.type === "Footer")];
}

/** Tek bir parçayı Renderer'a verilecek küçük bir spec'e çevirir. */
export function blockSpec(b: Block): Spec {
  const { auto: _auto, ...props } = b.props;
  return { root: b.key, elements: { [b.key]: { type: b.type, props, children: [] } } };
}

/** Tuvalin tamamını tek bir JSON spec olarak verir (JSON görünümü ve dışa aktarma için). */
export function canvasSpec(blocks: Block[], title: string): Spec {
  const elements: Elements = {};
  const put = (b: Block): string => {
    const { auto: _auto, ...props } = b.props;
    elements[b.key] = { type: b.type, props, children: (b.children ?? []).map(put) };
    return b.key;
  };
  const top = ordered(blocks).map(put);
  elements["canvas"] = { type: "Page", props: { title, subtitle: null }, children: top };
  return { root: "canvas", elements };
}
