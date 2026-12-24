"use client";

// KÜTÜPHANE 2: "Rapor" — aynı katalog, bambaşka bir uygulama.
// Grafik kütüphanesi yok: düz HTML ve küçük SVG. Yazdırmaya ve e-postaya uygun, sıkı bir rapor görünümü.
// Aynı JSON spec bu kütüphaneyle de çizilir: karar bir kez verilir, istenen yere uyarlanır.

import { defineRegistry } from "@json-render/react";
import { catalog } from "@/lib/catalog";
import { DATASETS, fmt, getRows, label } from "@/lib/data";
import { computeKpi } from "./kpi";

function Spark({ values, dashed }: { values: number[][]; dashed?: boolean }) {
  const all = values.flat();
  const min = Math.min(...all);
  const max = Math.max(...all);
  const n = values[0].length;
  const path = (vs: number[]) =>
    vs.map((v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * 100).toFixed(2)},${(36 - ((v - min) / (max - min || 1)) * 32 - 2).toFixed(2)}`).join(" ");
  return (
    <svg viewBox="0 0 100 36" preserveAspectRatio="none" className="rp-spark" aria-hidden>
      {values.map((vs, i) => (
        <path key={i} d={path(vs)} fill="none" stroke={i ? "var(--muted)" : "var(--ink)"} strokeWidth={i ? 1 : 1.6} strokeDasharray={i || dashed ? "3 2" : undefined} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

export const { registry: reportRegistry } = defineRegistry(catalog, {
  components: {
    Page: ({ props, children }) => (
      <article className="rp-page">
        <header>
          <h2>{props.title}</h2>
          <span>{props.subtitle}</span>
        </header>
        {children}
      </article>
    ),
    Grid: ({ children }) => <section className="rp-grid">{children}</section>,
    Insight: ({ props }) => <p className="rp-insight">{props.text}</p>,
    KpiCard: ({ props }) => {
      const k = computeKpi(props.dataset, props.measure, props.agg, props.range);
      return (
        <div className="rp-kpi">
          <span>{props.label}</span>
          <b>{fmt(k.value, props.format)}</b>
          {k.change !== null && <small>{k.change >= 0 ? "+" : "−"}%{fmt(Math.abs(k.change))}</small>}
        </div>
      );
    },
    LineChart: ({ props }) => {
      const rows = getRows(props.dataset, { range: props.range });
      const x = DATASETS[props.dataset]?.x ?? "ay";
      const vals = props.series.map((s) => rows.map((r) => Number(r[s])));
      const s0 = vals[0];
      return (
        <div className="rp-block">
          <h3>{props.title}</h3>
          <Spark values={vals} />
          <p className="rp-meta">
            {label(props.series[0])}: {rows[0][x]} {fmt(s0[0])} → {rows.at(-1)![x]} {fmt(s0.at(-1)!)}
            {props.series.length > 1 && <> · kesikli çizgi: {props.series.slice(1).map(label).join(", ")}</>}
          </p>
        </div>
      );
    },
    BarChart: ({ props }) => {
      const ds = DATASETS[props.dataset];
      const rows = getRows(props.dataset, { sortBy: props.measure, limit: props.limit });
      const max = Math.max(...rows.map((r) => Number(r[props.measure])));
      return (
        <div className="rp-block">
          <h3>{props.title}</h3>
          {rows.map((r, i) => (
            <div className="rp-bar" key={i}>
              <span>{String(r[ds?.x ?? ""])}</span>
              <i style={{ width: `${(Number(r[props.measure]) / max) * 100}%` }} />
              <b>{fmt(Number(r[props.measure]))}</b>
            </div>
          ))}
        </div>
      );
    },
    PieChart: ({ props }) => {
      const ds = DATASETS[props.dataset];
      const rows = getRows(props.dataset, { sortBy: props.measure });
      const total = rows.reduce((a, r) => a + Number(r[props.measure]), 0);
      return (
        <div className="rp-block">
          <h3>{props.title}</h3>
          <div className="rp-stack">
            {rows.map((r, i) => (
              <i key={i} style={{ width: `${(Number(r[props.measure]) / total) * 100}%`, opacity: 1 - i * 0.14 }} title={String(r[ds?.x ?? ""])} />
            ))}
          </div>
          <p className="rp-meta">
            {rows.map((r) => `${r[ds?.x ?? ""]} %${fmt((Number(r[props.measure]) / total) * 100)}`).join(" · ")}
          </p>
        </div>
      );
    },
    DataTable: ({ props }) => {
      const rows = getRows(props.dataset, { sortBy: props.sortBy, limit: props.limit, filter: props.filter });
      return (
        <div className="rp-block">
          <h3>{props.title}</h3>
          <div className="scroll">
            <table className="rp-table">
              <thead>
                <tr>{props.columns.map((c) => <th key={c}>{label(c)}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {props.columns.map((c) => (
                      <td key={c} className={typeof r[c] === "number" ? "n" : ""}>{typeof r[c] === "number" ? fmt(Number(r[c])) : String(r[c])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    },
    Alert: ({ props }) => (
      <p className="rp-alert">
        <b>{props.tone === "warning" ? "Dikkat:" : "Not:"}</b> {props.title}. {props.message}
      </p>
    ),
    Header: ({ props }) => (
      <header className="rp-header">
        <b>{props.title}</b>
        {props.subtitle && <span> — {props.subtitle}</span>}
        {props.links && <small>{props.links.join(" · ")}</small>}
      </header>
    ),
    Row: ({ props, children }) => (
      <div className="cells" style={{ ["--cols" as string]: props.columns }}>{children}</div>
    ),
    Text: ({ props }) => <p className="rp-text">{props.text}</p>,
    Card: ({ props }) => (
      <div className="rp-cardx">
        <b>{props.title}</b>
        <span>{props.text}</span>
      </div>
    ),
    Button: ({ props }) => <span className="rp-btn">[ {props.label} ]</span>,
    Image: ({ props }) => <p className="rp-img">[görsel{props.caption ? `: ${props.caption}` : ""}]</p>,
    Divider: () => <hr className="rp-hr" />,
    Spacer: ({ props }) => <div className={`spacer ${props.size}`} aria-hidden />,
    Footer: ({ props }) => <footer className="rp-footer">{props.text}</footer>,
  },
});
