"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { catalog } from "@/lib/catalog";
import { extractSignals, ruleModel } from "@/lib/decision/rule-model";
import type { Analysis, DecisionResult } from "@/lib/decision/types";
import { type Block, type MergeReport, applyRange, blockSpec, canvasSpec, emptyReport, isHalf, merge, ordered, removeKey } from "@/lib/canvas";
import { type Step, runCommand } from "@/lib/command";
import { studioRegistry } from "@/components/registry-studio";
import { reportRegistry } from "@/components/registry-report";

const EXAMPLES = [
  "Başlığı “Satış Raporu” olan, menülü bir header ekle",
  "Boş bir satır ekle",
  "Satıra 3 kart ekle",
  "Satış trendi",
  "Bölgelere göre karşılaştır",
  "Son 3 ay olsun",
  "Footer ekle",
  "Son kartı sil",
  "Geri al",
];

const ANALYSIS_TR: Record<Analysis, string> = {
  trend: "trend", compare: "karşılaştırma", share: "dağılım", rank: "sıralama",
  summary: "özet", detail: "ayrıntı", alert: "uyarı",
};
const DOMAIN_TR: Record<string, string> = {
  satis: "satış", urun: "ürün", musteri: "müşteri", web: "web trafiği", destek: "destek", stok: "stok",
};
const COMPONENT_TR: Record<string, string> = {
  LineChart: "Çizgi", BarChart: "Bar", PieChart: "Pasta", DataTable: "Tablo", KpiCard: "KPI", Alert: "Uyarı",
  Insight: "Özet", Page: "Sayfa", Grid: "Izgara", Header: "Header", Row: "Satır", Text: "Metin", Card: "Kart",
  Button: "Buton", Image: "Görsel", Divider: "Ayırıcı", Spacer: "Boşluk", Footer: "Footer",
};
const GROUPS: { title: string; names: string[] }[] = [
  { title: "Sayfa düzeni", names: ["Header", "Row", "Card", "Text", "Button", "Image", "Divider", "Spacer", "Footer"] },
  { title: "Veri", names: ["KpiCard", "LineChart", "BarChart", "PieChart", "DataTable", "Alert", "Insight"] },
  { title: "Kök ve yerleşim", names: ["Page", "Grid"] },
];

type Kind = "komut" | "veri" | "düzenleme" | "geri al";
interface IntentEntry {
  id: number;
  text: string;
  kind: Kind;
  report: MergeReport;
  steps: Step[];
  notes: string[];
  result?: DecisionResult;
}

type View = "canvas" | "json" | "catalog" | "prompt";
type Lib = "studio" | "report";

function countTypes(types: string[]) {
  const m = new Map<string, number>();
  for (const t of types) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m].map(([t, n]) => (n > 1 ? `${n} ${COMPONENT_TR[t] ?? t}` : COMPONENT_TR[t] ?? t)).join(", ");
}

export default function Home() {
  const [text, setText] = useState("");
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [log, setLog] = useState<IntentEntry[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("Adsız dashboard");
  const [view, setView] = useState<View>("canvas");
  const [lib, setLib] = useState<Lib>("studio");
  const [copied, setCopied] = useState(false);
  const nextId = useRef(1);
  const history = useRef<{ blocks: Block[]; title: string }[]>([]);
  const logEnd = useRef<HTMLDivElement>(null);

  const registry = lib === "studio" ? studioRegistry : reportRegistry;
  const spec = useMemo(() => canvasSpec(blocks, title), [blocks, title]);
  const json = useMemo(() => JSON.stringify(spec, null, 2), [spec]);
  const valid = useMemo(() => catalog.validate(spec).success, [spec]);
  const prompt = useMemo(() => catalog.prompt(), []);

  const add = async (intent: string) => {
    const t = intent.trim();
    if (!t) return;
    const id = nextId.current++;
    const sig = extractSignals(t);
    let entry: IntentEntry;
    let next = blocks;
    let nextTitle = title;

    if (/\bgeri al|\bundo\b/.test(sig.normalized)) {
      const prev = history.current.pop();
      entry = { id, text: t, kind: "geri al", report: emptyReport(), steps: [], notes: [prev ? "Tuval bir önceki niyetten önceki hâline döndü." : "Geri alınacak bir şey yok."] };
      if (prev) {
        next = prev.blocks;
        nextTitle = prev.title;
      }
    } else {
      const cmd = runCommand(t, blocks, id, title, sig.domains.map((d) => d.domain));
      if (cmd) {
        next = cmd.blocks;
        entry = { id, text: t, kind: "komut", report: cmd.report, steps: cmd.steps, notes: cmd.notes };
        const header = next.find((b) => b.type === "Header");
        if (header && cmd.report.added.concat(cmd.report.updated).includes(header)) nextTitle = String(header.props.title);
      } else if (blocks.length > 0 && sig.domains.length === 0 && sig.range !== null) {
        const r = applyRange(blocks, sig.range, id);
        next = r.blocks;
        entry = { id, text: t, kind: "düzenleme", report: r.report, steps: [], notes: [`Konu belirtilmedi; niyet tuvaldeki parçaların dönemini son ${sig.range} aya çeken bir düzenleme olarak yorumlandı.`] };
      } else {
        const result = await ruleModel.decide(t);
        const r = merge(result.spec, id, blocks);
        next = r.blocks;
        if (!blocks.some((b) => b.type !== "Header" && b.type !== "Footer") && r.report.added.length && !blocks.some((b) => b.type === "Header")) {
          const pageTitle = result.spec.elements[result.spec.root]?.props?.title;
          if (typeof pageTitle === "string") nextTitle = pageTitle;
        }
        entry = { id, text: t, kind: "veri", report: r.report, steps: [], notes: result.notes, result };
      }
      history.current.push({ blocks, title });
    }

    setBlocks(next);
    setTitle(nextTitle);
    setLog((l) => [...l, entry]);
    const touched = [...entry.report.added, ...entry.report.updated];
    setFresh(new Set(touched.map((b) => b.key)));
    setText("");
    setView("canvas");
    requestAnimationFrame(() => {
      if (touched[0]) document.getElementById(`blk-${touched[0].key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      logEnd.current?.scrollIntoView({ block: "end" });
    });
  };

  useEffect(() => {
    if (!fresh.size) return;
    const t = setTimeout(() => setFresh(new Set()), 2200);
    return () => clearTimeout(t);
  }, [fresh]);

  const remove = (key: string) => {
    history.current.push({ blocks, title });
    setBlocks((bs) => removeKey(bs, key));
  };
  const clear = () => {
    history.current = [];
    setBlocks([]);
    setLog([]);
    setTitle("Adsız dashboard");
  };

  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* pano izni yoksa geç */
    }
  };

  // Yarım genişlikteki grafikler ikişer ikişer dizilir; tek kalan tam genişliğe yayılır
  const list = ordered(blocks);
  const wideAlone = new Set<string>();
  for (let i = 0; i < list.length; ) {
    if (!isHalf(list[i])) { i++; continue; }
    let j = i;
    while (j < list.length && isHalf(list[j])) j++;
    if ((j - i) % 2 === 1) wideAlone.add(list[j - 1].key);
    i = j;
  }

  const bar = (b: Block, label = "Kaldır") => (
    <div className="blk-bar">
      <span>#{b.intentId}</span>
      <button onClick={() => remove(b.key)} aria-label={`${COMPONENT_TR[b.type] ?? b.type} parçasını kaldır`}>{label}</button>
    </div>
  );

  const renderLeaf = (b: Block, cls = "") => (
    <div id={`blk-${b.key}`} key={b.key} className={`blk ${cls} ${fresh.has(b.key) ? "fresh" : ""}`}>
      {bar(b)}
      <Renderer spec={blockSpec(b)} registry={registry} />
    </div>
  );

  const renderTop = (b: Block) => {
    if (b.type === "Row") {
      const kids = b.children ?? [];
      const cols = Math.max(Number(b.props.columns), kids.length, 1);
      const empty = Math.max(0, cols - kids.length);
      return (
        <div id={`blk-${b.key}`} key={b.key} className={`blk row ${fresh.has(b.key) ? "fresh" : ""} ${b.props.auto ? "auto" : ""}`}>
          {!b.props.auto && bar(b, "Satırı kaldır")}
          <div className="cells" style={{ ["--cols" as string]: cols }}>
            {kids.map((c) => renderLeaf(c))}
            {Array.from({ length: empty }).map((_, i) => (
              <div className="cell-empty" key={i}>
                {kids.length === 0 && empty === 1 ? "Boş satır · içine eklemek için: “satıra kart ekle”" : "Boş hücre"}
              </div>
            ))}
          </div>
        </div>
      );
    }
    return renderLeaf(b, isHalf(b) && !wideAlone.has(b.key) ? "half" : "");
  };

  const onCanvas = new Set(blocks.flatMap((b) => [b.key, ...(b.children ?? []).map((c) => c.key)]));

  return (
    <div className="app">
      {/* ---------- TUVAL ---------- */}
      <main className="canvas" aria-label="Tuval">
        <div className="tools">
          <div className="seg" role="group" aria-label="Görünüm">
            {(["canvas", "json", "catalog", "prompt"] as View[]).map((v) => (
              <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                {v === "canvas" ? "Tuval" : v === "json" ? "JSON spec" : v === "catalog" ? "Onaylı bileşenler" : "LLM istemi"}
              </button>
            ))}
          </div>
          {view === "canvas" && blocks.length > 0 && (
            <div className="seg" role="group" aria-label="Bileşen kütüphanesi">
              <button aria-pressed={lib === "studio"} onClick={() => setLib("studio")}>Stüdyo</button>
              <button aria-pressed={lib === "report"} onClick={() => setLib("report")}>Rapor</button>
            </div>
          )}
        </div>

        {view === "canvas" && blocks.length === 0 && (
          <div className="empty">
            <p>Tuval boş.</p>
            <p>Yandaki panele yaz: “header ekle”, “boş bir satır ekle”, “satıra 3 kart ekle” ya da “satış trendi”.</p>
          </div>
        )}

        {view === "canvas" && blocks.length > 0 && (
          <div className={lib === "studio" ? "st-page" : "rp-page"}>
            {!blocks.some((b) => b.type === "Header") && (
              <input className="title" aria-label="Dashboard başlığı" value={title} onChange={(e) => setTitle(e.target.value)} />
            )}
            <JSONUIProvider registry={registry}>
              <div className="flow">{list.map((b) => <Fragment key={b.key}>{renderTop(b)}</Fragment>)}</div>
            </JSONUIProvider>
          </div>
        )}

        {view === "json" && (
          <div className="pane">
            <button className="copy" onClick={() => copy(json)}>{copied ? "Kopyalandı" : "Kopyala"}</button>
            <p className="hint">
              Tuvalin tamamı tek bir JSON spec. Kod değil; onaylı bileşenlerin adları ve ayarları.{" "}
              <b>{valid ? "Katalog doğrulaması: geçti." : "Katalog doğrulaması: geçmedi."}</b>
            </p>
            <pre className="code">{json}</pre>
          </div>
        )}
        {view === "catalog" && (
          <div className="pane">
            <p className="hint">
              Sistem yalnızca bu {catalog.componentNames.length} bileşenden seçer; yeni bileşen ya da kod üretmez. Her çıktı <code>catalog.validate()</code> ile bu listeye göre denetlenir.
            </p>
            {GROUPS.map((g) => (
              <section key={g.title} className="cat">
                <h2>{g.title}</h2>
                {g.names.map((n) => {
                  const used = blocks.flatMap((b) => [b, ...(b.children ?? [])]).filter((b) => b.type === n).length;
                  return (
                    <div className="cat-row" key={n}>
                      <b>{n}</b>
                      <span>{(catalog.data.components as Record<string, { description?: string }>)[n]?.description}</span>
                      <em>{used ? `tuvalde ${used}` : ""}</em>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        )}
        {view === "prompt" && (
          <div className="pane">
            <button className="copy" onClick={() => copy(prompt)}>{copied ? "Kopyalandı" : "Kopyala"}</button>
            <p className="hint">Kural tabanlı model yerine bir LLM kullanılırsa json-render katalogdan bu sistem istemini otomatik üretir. LLM yalnızca bu bileşenleri kullanabilir.</p>
            <pre className="code">{prompt}</pre>
          </div>
        )}
      </main>

      {/* ---------- NİYET PANELİ ---------- */}
      <aside className="side" aria-label="Niyetler">
        <div className="side-h">
          <h1>Niyetler</h1>
          {log.length > 0 && <button className="link" onClick={clear}>Tuvali temizle</button>}
        </div>

        <div className="log">
          {log.length === 0 && (
            <div className="intro">
              <p>Her cümle bir niyet. Düzen komutları (“header ekle”, “satıra kart ekle”, “kartı sil”) onaylı bileşenleri doğrudan yerleştirir; veri niyetleri (“satış trendi”) karar modeline gider ve uygun grafiği seçer.</p>
            </div>
          )}

          {log.map((e) => {
            const parts: string[] = [];
            if (e.report.added.length) parts.push(`Eklendi: ${countTypes(e.report.added.map((b) => b.type))}`);
            if (e.report.updated.length) parts.push(`Güncellendi: ${countTypes(e.report.updated.map((b) => b.type))}`);
            if (e.report.removed.length) parts.push(`Silindi: ${countTypes(e.report.removed.map((b) => b.type))}`);
            if (e.report.skipped) parts.push(`${e.report.skipped} parça zaten tuvaldeydi`);
            const mine = [...e.report.added, ...e.report.updated];
            const gone = mine.filter((m) => !onCanvas.has(m.key)).length;
            return (
              <div className="msg" key={e.id}>
                <p className="msg-t"><span>#{e.id}</span>{e.text}</p>
                <p className="msg-r">
                  <i className={`kind k-${e.kind.replace(" ", "")}`}>{e.kind}</i>
                  {parts.length ? parts.join(" · ") : e.notes[0] ?? "Değişiklik yok."}
                  {gone > 0 && gone < mine.length + 1 && mine.length > 0 && " (bir kısmı sonradan değişti)"}
                </p>
                {(e.steps.length > 0 || e.result) && (
                  <details>
                    <summary>Karar izi</summary>
                    {e.steps.length > 0 && (
                      <ol className="steps">
                        {e.steps.map((s, i) => (
                          <li key={i} className={s.action === "atla" ? "off" : ""}>
                            <b>{s.action}</b> {s.component} <span>→ {s.where}</span>
                            <small>Kural: {s.rule}</small>
                          </li>
                        ))}
                      </ol>
                    )}
                    {e.result && (
                      <>
                        <div className="tags">
                          {e.result.signals.domains.map((d) => <span className="tag" key={d.domain}>konu: <b>{DOMAIN_TR[d.domain]}</b></span>)}
                          {e.result.signals.analyses.map((a) => <span className="tag" key={a.type}>analiz: <b>{ANALYSIS_TR[a.type]}</b></span>)}
                          {e.result.signals.dimensions.map((d) => <span className="tag" key={d}>kırılım: <b>{d}</b></span>)}
                          {e.result.signals.range && <span className="tag">dönem: <b>son {e.result.signals.range} ay</b></span>}
                          {e.result.signals.topN && <span className="tag">ilk <b>{e.result.signals.topN}</b></span>}
                        </div>
                        {e.result.decisions.map((d) => {
                          const max = Math.max(...d.candidates.map((c) => c.score), 1);
                          return (
                            <div className="dec" key={d.dataset}>
                              <div className="dec-h">{d.datasetLabel}<span>{d.chosen.map((c) => COMPONENT_TR[c]).join(" + ")}</span></div>
                              <ul>{d.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                              {d.candidates.map((c) => (
                                <div className={`cand ${c.blocked || c.score === 0 ? "off" : ""}`} key={c.component}>
                                  <span>{COMPONENT_TR[c.component]}</span>
                                  <i style={{ width: `${(c.score / max) * 100}%` }} />
                                  <em>{c.score.toFixed(1)}</em>
                                  {c.blocked && <span className="cand-why">{c.blocked}</span>}
                                </div>
                              ))}
                            </div>
                          );
                        })}
                      </>
                    )}
                    {e.notes.length > 0 && <ul className="notes">{e.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
                  </details>
                )}
              </div>
            );
          })}
          <div ref={logEnd} />
        </div>

        <div className="composer">
          <div className="chips" aria-label="Örnek niyetler">
            {EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => add(ex)}>{ex}</button>
            ))}
          </div>
          <form
            className="ask"
            onSubmit={(ev) => {
              ev.preventDefault();
              add(text);
            }}
          >
            <textarea
              id="intent"
              aria-label="Niyet"
              placeholder="Ör. header ekle · boş bir satır ekle · satıra 2 kart ekle"
              value={text}
              onChange={(ev) => setText(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault();
                  add(text);
                }
              }}
            />
            <button type="submit" disabled={!text.trim()}>Tuvale ekle</button>
          </form>
        </div>
      </aside>
    </div>
  );
}
