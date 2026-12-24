import type { Spec } from "@json-render/core";
import type { Domain } from "../data";

export type Analysis = "trend" | "compare" | "share" | "rank" | "summary" | "detail" | "alert";

export interface Signals {
  normalized: string;
  domains: { domain: Domain; hits: string[] }[];
  analyses: { type: Analysis; hits: string[] }[];
  range: number | null; // son N ay
  topN: number | null;
  dimensions: string[]; // bolge, kategori, kaynak...
  measures: string[]; // kullanıcının adını andığı ölçüler
  defaulted: boolean; // hiçbir analiz türü bulunamadıysa "genel bakış" varsayıldı
}

export interface Candidate {
  component: string;
  score: number;
  blocked?: string; // bu bileşen neden elendi
}

export interface Decision {
  dataset: string;
  datasetLabel: string;
  relevance: number;
  chosen: string[];
  reasons: string[];
  candidates: Candidate[];
}

export interface DecisionResult {
  spec: Spec;
  signals: Signals;
  decisions: Decision[];
  notes: string[];
  model: string;
}

/** Her karar modeli bu arayüzü uygular: intent alır, JSON spec + gerekçe döndürür. */
export interface DecisionModel {
  name: string;
  decide(intent: string): Promise<DecisionResult>;
}
