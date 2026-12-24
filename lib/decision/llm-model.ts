// LLM TABANLI KARAR MODELİ (isteğe bağlı)
// Kural tabanlı modelle aynı arayüzü uygular; API anahtarı olduğunda onun yerine takılır.
// Model kod yazmaz: katalogdaki bileşenlerle bir JSON spec döndürür, spec katalog şemasına göre doğrulanır.
// Doğrulama başarısız olursa kural tabanlı modele geri düşülür.
//
// Not: Bu dosya bir API anahtarıyla henüz denenmedi. Statik demoda kullanılmıyor;
// anahtarı tarayıcıya koymamak için gerçek kullanımda bir sunucu route'u (app/api/...) üzerinden çağırın.

import type { Spec } from "@json-render/core";
import { catalog } from "../catalog";
import { DATASETS } from "../data";
import { ruleModel, extractSignals } from "./rule-model";
import type { DecisionModel, DecisionResult } from "./types";

function systemPrompt() {
  const datasets = Object.values(DATASETS)
    .map((d) => `- ${d.id} (${d.label}): şekil=${d.shape}, x=${d.x}, ölçüler=${d.measures.join(", ")}, satır=${d.rows.length}`)
    .join("\n");
  return [
    catalog.prompt(), // json-render: bileşenlerin açıklamaları ve props şemaları
    "",
    "Kullanabileceğin veri setleri:",
    datasets,
    "",
    "Kurallar:",
    "- Yalnızca katalogdaki bileşenleri ve yukarıdaki veri setlerini kullan.",
    "- Kök eleman bir Page olmalı. KPI kartlarını 4 sütunlu, grafikleri 2 sütunlu Grid içine koy.",
    "- Zaman serisi için LineChart, kategori karşılaştırması için BarChart, 6 veya daha az kategorili dağılım için PieChart, ayrıntı için DataTable seç.",
    "- Yalnızca JSON döndür: { root, elements }.",
  ].join("\n");
}

export function createLlmModel(opts: { endpoint: string; apiKey: string; model: string }): DecisionModel {
  return {
    name: `LLM karar modeli (${opts.model})`,
    async decide(intent: string): Promise<DecisionResult> {
      try {
        // OpenAI uyumlu bir sohbet uç noktası varsayılmıştır
        const res = await fetch(opts.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
          body: JSON.stringify({
            model: opts.model,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemPrompt() },
              { role: "user", content: intent },
            ],
          }),
        });
        const json = await res.json();
        const spec = JSON.parse(json.choices[0].message.content) as Spec;
        const v = catalog.validate(spec);
        if (!v.success) throw new Error("Spec katalog şemasına uymadı");
        return { spec, signals: extractSignals(intent), decisions: [], notes: ["Kararları LLM verdi; spec katalog şemasına göre doğrulandı."], model: this.name };
      } catch (e) {
        const fallback = await ruleModel.decide(intent);
        fallback.notes.unshift(`LLM başarısız oldu (${(e as Error).message}); kural tabanlı modele geri düşüldü.`);
        return fallback;
      }
    },
  };
}
