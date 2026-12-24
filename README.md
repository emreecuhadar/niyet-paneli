# Intent'ten dashboard

**Canlı demo:** https://emreecuhadar.github.io/niyet-paneli/ (`gh-pages` dalındaki statik derleme)

Bembeyaz, boş bir tuvalle başlar. Kullanıcı yandaki panele ne görmek istediğini bir cümleyle yazar (intent); her niyet tuvale yeni parçalar ekler ya da var olanları düzenler. Bir **karar modeli** bileşen kataloğundan en uygun bileşenleri seçer ve kod yerine bir **JSON spec** üretir. Bu spec, aynı kataloğu uygulayan herhangi bir bileşen kütüphanesiyle çizilebilir.

Altyapı: [vercel-labs/json-render](https://github.com/vercel-labs/json-render) (katalog, spec formatı, doğrulama, React renderer), Next.js, recharts.

## Akış

```
intent ──► sinyaller ──► hangi veri? ──► hangi bileşen? ──► JSON spec ──► renderer
          (konu, analiz   (veri setlerine  (uygunluk        (katalog     (Stüdyo ya da
           türü, dönem,    alaka puanı)     kuralları,       şemasına     Rapor
           ilk N, kırılım)                  puanlar)         göre         kütüphanesi)
                                                             doğrulanır)
```

## Dosyalar

| Dosya | Görevi |
|---|---|
| `lib/catalog.ts` | Bileşen kataloğu: her bileşenin props şeması (zod) ve "ne zaman kullanılır" açıklaması |
| `lib/decision/rule-model.ts` | Kural tabanlı karar modeli; API anahtarı gerektirmez, her kararı gerekçesiyle döndürür |
| `lib/decision/llm-model.ts` | Aynı arayüzü uygulayan LLM modeli (isteğe bağlı, henüz bir anahtarla denenmedi) |
| `lib/decision/types.ts` | `DecisionModel` arayüzü: `decide(intent) → { spec, signals, decisions, notes }` |
| `components/registry-studio.tsx` | 1. kütüphane: recharts ile etkileşimli grafikler |
| `components/registry-report.tsx` | 2. kütüphane: grafik kütüphanesiz, sıkı rapor görünümü |
| `lib/data.ts` | Örnek (uydurma) veri setleri |
| `lib/command.ts` | Düzen komutları: ekle / satıra ekle / sil, yerleştirme kuralları |
| `lib/canvas.ts` | Tuval: niyetlerin ürettiği parçaları ekler, aynı kimlikteki parçayı günceller, birebir aynısını atlar |
| `app/page.tsx` | Arayüz: boş tuval + niyet paneli (geçmiş, karar izi), JSON spec ve LLM istemi görünümleri |

## Düzen komutları

Kod ya da yeni bileşen üretilmez; komutlar katalogdaki onaylı bileşenleri onaylı varsayılan içerikle yerleştirir. Tırnak içinde verilen metin ("Satış Raporu") yalnızca metin alanına yazılır.

| Komut | Ne olur |
|---|---|
| `header ekle`, `başlığı “Satış Raporu” olan menülü bir header ekle` | Header en üste eklenir (sayfada tek olur) |
| `boş bir satır ekle`, `3 sütunlu satır ekle` | Boş satır eklenir; boş hücreler kesikli çerçeveyle görünür |
| `satıra 3 kart ekle`, `2. satıra buton ekle`, `satıra 2 kpi ekle` | Bileşenler satırın hücrelerine yerleşir (en fazla 4) |
| `metin ekle “...”`, `görsel ekle`, `ayırıcı ekle`, `boşluk ekle`, `en üste görsel ekle` | Üst seviyeye eklenir |
| `footer ekle` | Footer en alta eklenir (sayfada tek olur) |
| `son kartı sil`, `tüm kartları sil`, `header'ı sil`, `grafiği sil`, `tabloyu sil` | Belirtilen parça silinir; hangisi olduğu söylenmezse en son eklenen |
| `geri al` | Tuval bir önceki hâline döner |

Kurallar (`lib/command.ts`): Header/Footer tekildir ve en üstte/en altta durur; Header, Footer ve Satır bir satırın içine konamaz; bir satır en fazla 4 sütun olur. Her kararın kuralı panelde "Karar izi" altında görünür.

## Tuval nasıl birikir

Her parçanın bir kimliği var (ör. `line:satis_aylik:gelir,hedef`, `kpi:Toplam gelir`).

- Tuvalde aynı kimlik yoksa parça **eklenir**.
- Aynı kimlik var ama ayarı farklıysa (dönem, ilk N gibi) parça yerinde **güncellenir**.
- Birebir aynısı varsa **atlanır**.
- Konu belirtmeyen ama dönem içeren niyetler ("son 3 ay olsun") yeni parça üretmez; tuvaldeki tüm parçaların dönemini değiştirir.
- Her parçanın üstünde onu üreten niyetin numarası ve bir "Kaldır" düğmesi var.

## Bileşen seçme kuralları (özet)

- Zaman serisi + trend/özet → **LineChart**
- Kategori + karşılaştırma/sıralama → **BarChart** (sıralamada yatay)
- Kategori + dağılım/pay, en fazla 6 kategori → **PieChart** (6'dan fazlaysa elenir)
- Ayrıntı/liste ya da kayıt verisinde uyarı → **DataTable**
- Özet/trend istendiğinde → üst satırda **KpiCard**
- Veride gerçek bir risk varsa (kritik stok, hedefin altında kalma) → **Alert**

Her aday bileşen puanlanır; elenenler nedeniyle birlikte arayüzde gösterilir.

## Çalıştırma

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # statik çıktı: out/
```

## LLM'e geçmek

`ruleModel` yerine `createLlmModel({ endpoint, apiKey, model })` kullanılır. Sistem istemi `catalog.prompt()` ile katalogdan otomatik üretilir; LLM'in döndürdüğü spec `catalog.validate()` ile doğrulanır, uymazsa kural tabanlı modele geri düşülür. Anahtarı tarayıcıya koymamak için çağrıyı bir sunucu route'una (`app/api/...`) taşıyın; bunun için `next.config.ts` içindeki `output: "export"` satırını kaldırmak gerekir.

## Yapay zekâ beyanı

Bu projenin kodu ve metni Claude ile hazırlandı.
