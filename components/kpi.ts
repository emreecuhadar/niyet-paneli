import { DATASETS, getRows } from "@/lib/data";

/** KPI değeri ve bir önceki eşit uzunluktaki döneme göre değişim (%). */
export function computeKpi(dataset: string, measure: string, agg: "sum" | "last" | "avg", range: number | null) {
  const ds = DATASETS[dataset];
  const all = getRows(dataset).map((r) => Number(r[measure]));
  const reduce = (xs: number[]) =>
    agg === "sum" ? xs.reduce((a, b) => a + b, 0) : agg === "avg" ? xs.reduce((a, b) => a + b, 0) / xs.length : xs[xs.length - 1];

  if (!ds || ds.shape !== "timeseries") return { value: reduce(all), change: null as number | null, basis: "" };

  const r = range ?? 12;
  const cur = all.slice(-r);
  let prev = all.slice(-2 * r, -r);
  let basis = "önceki döneme göre";
  if (prev.length < r) {
    // Önceki dönem verisi yoksa dönemin ilk yarısıyla ikinci yarısını karşılaştır
    const h = Math.floor(cur.length / 2);
    prev = cur.slice(0, h);
    basis = "dönemin ilk yarısına göre";
    const second = cur.slice(-h);
    const a = agg === "last" ? prev[prev.length - 1] : prev.reduce((x, y) => x + y, 0) / prev.length;
    const b = agg === "last" ? second[second.length - 1] : second.reduce((x, y) => x + y, 0) / second.length;
    return { value: reduce(cur), change: ((b - a) / a) * 100, basis };
  }
  const a = reduce(prev);
  const b = reduce(cur);
  return { value: b, change: ((b - a) / a) * 100, basis };
}
