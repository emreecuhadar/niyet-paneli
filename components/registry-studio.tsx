"use client";

// KÜTÜPHANE 1: "Stüdyo" — recharts ile zengin, etkileşimli bileşenler.
// Katalogdaki her bileşen adı burada gerçek bir React bileşenine eşlenir.

import { defineRegistry } from "@json-render/react";
import {
  Bar, BarChart as RBarChart, CartesianGrid, Cell, Legend, Line, LineChart as RLineChart,
  Pie, PieChart as RPieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { catalog } from "@/lib/catalog";
import { DATASETS, fmt, getRows, label } from "@/lib/data";
import { computeKpi } from "./kpi";

const INK = "var(--ink)";
const SERIES = ["var(--ink)", "var(--muted)", "var(--accent-ink)"];
const SLICES = ["var(--ink)", "#55554f", "#85857f", "#b0b0aa", "var(--plane)", "#e9e9e5"];
const tick = { fill: "var(--muted)", fontSize: 12 };
const tip = { contentStyle: { background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 0, fontSize: 13 }, labelStyle: { color: "var(--ink)" } };
const num = (v: unknown) => (Math.abs(Number(v)) < 10 ? fmt(Number(v), "percent").replace("%", "") : fmt(Number(v)));

export const { registry: studioRegistry } = defineRegistry(catalog, {
  components: {
    Page: ({ props, children }) => (
      <article className="st-page">
        <header>
          <h2>{props.title}</h2>
          {props.subtitle && <p>{props.subtitle}</p>}
        </header>
        {children}
      </article>
    ),
    Grid: ({ props, children }) => (
      <section className="st-grid" style={{ ["--cols" as string]: props.columns }}>
        {props.title && <h3>{props.title}</h3>}
        {children}
      </section>
    ),
    Insight: ({ props }) => <p className="st-insight">{props.text}</p>,
    KpiCard: ({ props }) => {
      const k = computeKpi(props.dataset, props.measure, props.agg, props.range);
      const up = (k.change ?? 0) >= 0;
      return (
        <div className="st-kpi">
          <span className="st-kpi-l">{props.label}</span>
          <strong>{fmt(k.value, props.format)}</strong>
          {k.change !== null && (
            <span className={up ? "up" : "down"}>
              {up ? "▲" : "▼"} %{fmt(Math.abs(k.change))} <em>{k.basis}</em>
            </span>
          )}
        </div>
      );
    },
    LineChart: ({ props }) => {
      const rows = getRows(props.dataset, { range: props.range });
      const x = DATASETS[props.dataset]?.x ?? "ay";
      return (
        <figure className="st-card">
          <figcaption>{props.title}</figcaption>
          <ResponsiveContainer width="100%" height={240}>
            <RLineChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey={x} tick={tick} axisLine={false} tickLine={false} />
              <YAxis tick={tick} axisLine={false} tickLine={false} width={56} tickFormatter={num} />
              <Tooltip {...tip} formatter={(v, n) => [num(v), label(String(n))]} />
              {props.series.length > 1 && <Legend formatter={(v) => <span style={{ color: "var(--ink)", fontSize: 13 }}>{label(String(v))}</span>} />}
              {props.series.map((s, i) => (
                <Line key={s} type="monotone" dataKey={s} stroke={SERIES[i]} strokeWidth={i === 0 ? 2.5 : 1.75} strokeDasharray={i === 1 ? "5 4" : undefined} dot={false} isAnimationActive={false} />
              ))}
            </RLineChart>
          </ResponsiveContainer>
        </figure>
      );
    },
    BarChart: ({ props }) => {
      const ds = DATASETS[props.dataset];
      const rows = getRows(props.dataset, { sortBy: props.measure, limit: props.limit });
      const x = ds?.x ?? "kategori";
      return (
        <figure className="st-card">
          <figcaption>{props.title}</figcaption>
          <ResponsiveContainer width="100%" height={props.horizontal ? Math.max(200, rows.length * 38) : 240}>
            {props.horizontal ? (
              <RBarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={num} />
                <YAxis type="category" dataKey={x} tick={{ ...tick, fill: "var(--ink)" }} width={128} axisLine={false} tickLine={false} />
                <Tooltip {...tip} cursor={{ fill: "var(--plane)" }} formatter={(v) => [num(v), label(props.measure)]} />
                <Bar dataKey={props.measure} fill={INK} barSize={18} isAnimationActive={false}>
                  {rows.map((_, i) => <Cell key={i} fill={i === 0 ? "var(--accent-ink)" : INK} />)}
                </Bar>
              </RBarChart>
            ) : (
              <RBarChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey={x} tick={tick} axisLine={false} tickLine={false} interval={0} />
                <YAxis tick={tick} axisLine={false} tickLine={false} width={56} tickFormatter={num} />
                <Tooltip {...tip} cursor={{ fill: "var(--plane)" }} formatter={(v) => [num(v), label(props.measure)]} />
                <Bar dataKey={props.measure} fill={INK} barSize={28} isAnimationActive={false} />
              </RBarChart>
            )}
          </ResponsiveContainer>
        </figure>
      );
    },
    PieChart: ({ props }) => {
      const ds = DATASETS[props.dataset];
      const rows = getRows(props.dataset, { sortBy: props.measure });
      const total = rows.reduce((a, r) => a + Number(r[props.measure]), 0);
      return (
        <figure className="st-card">
          <figcaption>{props.title}</figcaption>
          <div className="st-pie">
            <ResponsiveContainer width="100%" height={220}>
              <RPieChart>
                <Pie data={rows} dataKey={props.measure} nameKey={ds?.x} innerRadius="55%" outerRadius="90%" stroke="var(--bg)" strokeWidth={2} isAnimationActive={false}>
                  {rows.map((_, i) => <Cell key={i} fill={SLICES[i % SLICES.length]} />)}
                </Pie>
                <Tooltip {...tip} formatter={(v) => [`${num(v)} (%${fmt((Number(v) / total) * 100)})`, label(props.measure)]} />
              </RPieChart>
            </ResponsiveContainer>
            <ul>
              {rows.map((r, i) => (
                <li key={i}>
                  <i style={{ background: SLICES[i % SLICES.length] }} />
                  {String(r[ds?.x ?? ""])}
                  <b>%{fmt((Number(r[props.measure]) / total) * 100)}</b>
                </li>
              ))}
            </ul>
          </div>
        </figure>
      );
    },
    DataTable: ({ props }) => {
      const rows = getRows(props.dataset, { sortBy: props.sortBy, limit: props.limit, filter: props.filter });
      return (
        <figure className="st-card st-wide">
          <figcaption>{props.title}</figcaption>
          <div className="scroll">
            <table>
              <thead>
                <tr>{props.columns.map((c) => <th key={c}>{label(c)}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {props.columns.map((c) => (
                      <td key={c} className={typeof r[c] === "number" ? "n" : ""}>
                        {typeof r[c] === "number" ? fmt(Number(r[c]), c.includes("oran") ? "percent" : "number") : String(r[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
      );
    },
    Alert: ({ props }) => (
      <div className={`st-alert ${props.tone}`} role="status">
        <strong>{props.title}</strong>
        <span>{props.message}</span>
      </div>
    ),
    Header: ({ props }) => (
      <header className="st-header">
        <div>
          <strong>{props.title}</strong>
          {props.subtitle && <span>{props.subtitle}</span>}
        </div>
        {props.links && (
          <nav>
            {props.links.map((l) => <a key={l} href="#" onClick={(e) => e.preventDefault()}>{l}</a>)}
          </nav>
        )}
      </header>
    ),
    Row: ({ props, children }) => (
      <div className="cells" style={{ ["--cols" as string]: props.columns }}>{children}</div>
    ),
    Text: ({ props }) => <p className="st-text">{props.text}</p>,
    Card: ({ props }) => (
      <div className="st-cardx">
        <strong>{props.title}</strong>
        <p>{props.text}</p>
      </div>
    ),
    Button: ({ props }) => (
      <button type="button" className={`st-btn ${props.variant}`}>{props.label}</button>
    ),
    Image: ({ props }) => (
      <figure className="st-img">
        <div aria-hidden>
          <svg viewBox="0 0 48 36" width="48" height="36"><rect x="1" y="1" width="46" height="34" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="14" cy="12" r="4" fill="currentColor" /><path d="M2 32 L18 18 L28 26 L36 20 L46 30" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        </div>
        {props.caption && <figcaption>{props.caption}</figcaption>}
      </figure>
    ),
    Divider: () => <hr className="st-hr" />,
    Spacer: ({ props }) => <div className={`spacer ${props.size}`} aria-hidden />,
    Footer: ({ props }) => <footer className="st-footer">{props.text}</footer>,
  },
});
