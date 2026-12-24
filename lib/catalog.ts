// BİLEŞEN KATALOĞU
// Karar modelinin (kural tabanlı ya da LLM) kullanabileceği bileşenlerin tam listesi.
// Her bileşenin: (1) props şeması (zod) ve (2) "ne zaman kullanılır" açıklaması var.
// Model bu katalogun DIŞINA çıkamaz; ürettiği JSON bu şemaya göre doğrulanır.

import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";

const format = z.enum(["number", "currency", "percent", "hours"]);

export const catalog = defineCatalog(schema, {
  components: {
    Page: {
      props: z.object({ title: z.string(), subtitle: z.string().nullable() }),
      slots: ["default"],
      description: "Dashboard'un kök kapsayıcısı. Her spec tam olarak bir Page ile başlar.",
    },
    Grid: {
      props: z.object({ columns: z.number().int().min(1).max(4), title: z.string().nullable() }),
      slots: ["default"],
      description: "Bileşenleri yan yana dizer. KPI kartları için 4, grafikler için 2 sütun uygundur.",
    },
    Insight: {
      props: z.object({ text: z.string() }),
      description: "Verinin bir cümlelik özeti. Sayfanın en üstünde, kullanıcının sorusuna doğrudan cevap verir.",
    },
    KpiCard: {
      props: z.object({
        label: z.string(),
        dataset: z.string(),
        measure: z.string(),
        agg: z.enum(["sum", "last", "avg"]),
        format,
        range: z.number().int().nullable(),
      }),
      description: "Tek bir sayıyı ve önceki döneme göre değişimini gösterir. Kullanıcı özet, genel durum, toplam ya da KPI istediğinde kullanılır.",
    },
    LineChart: {
      props: z.object({
        title: z.string(),
        dataset: z.string(),
        series: z.array(z.string()).min(1).max(3),
        range: z.number().int().nullable(),
      }),
      description: "Zaman içindeki değişimi gösterir. Kullanıcı trend, gelişim, artış/azalış ya da 'ay ay' istediğinde ve veri zaman serisiyse kullanılır.",
    },
    BarChart: {
      props: z.object({
        title: z.string(),
        dataset: z.string(),
        measure: z.string(),
        horizontal: z.boolean(),
        limit: z.number().int().nullable(),
      }),
      description: "Kategorileri birbiriyle karşılaştırır. Kullanıcı karşılaştırma, '... göre', sıralama ya da 'en çok/en az' istediğinde kullanılır. Sıralamada yatay tercih edilir.",
    },
    PieChart: {
      props: z.object({ title: z.string(), dataset: z.string(), measure: z.string() }),
      description: "Bir bütünün parçalara dağılımını gösterir. Yalnızca kullanıcı pay, oran ya da dağılım istediğinde ve kategori sayısı 6 veya daha azsa kullanılır.",
    },
    DataTable: {
      props: z.object({
        title: z.string(),
        dataset: z.string(),
        columns: z.array(z.string()).min(1),
        sortBy: z.string().nullable(),
        limit: z.number().int().nullable(),
        filter: z.string().nullable(),
      }),
      description: "Satır satır ayrıntı gösterir. Kullanıcı liste, detay, tablo ya da kayıtların kendisini istediğinde kullanılır.",
    },
    Alert: {
      props: z.object({ tone: z.enum(["warning", "info"]), title: z.string(), message: z.string() }),
      description: "Dikkat gerektiren bir durumu vurgular (kritik stok, hedefin altında kalma gibi). Yalnızca veride gerçekten bir risk varsa kullanılır.",
    },

    // ---- Sayfa düzeni bileşenleri ----
    Header: {
      props: z.object({ title: z.string(), subtitle: z.string().nullable(), links: z.array(z.string()).nullable() }),
      description: "Sayfanın üst bilgisi: başlık, isteğe bağlı alt başlık ve menü bağlantıları. Sayfada en fazla bir tane olur ve her zaman en üstte durur.",
    },
    Row: {
      props: z.object({ columns: z.number().int().min(1).max(4) }),
      slots: ["default"],
      description: "Yatay bir satır. Boş eklenebilir; içine kart, metin, buton, görsel ya da KPI konur. En fazla 4 sütun.",
    },
    Text: {
      props: z.object({ text: z.string() }),
      description: "Düz metin paragrafı.",
    },
    Card: {
      props: z.object({ title: z.string(), text: z.string() }),
      description: "Başlık ve kısa açıklamadan oluşan kart. Genelde bir satırın içinde yan yana kullanılır.",
    },
    Button: {
      props: z.object({ label: z.string(), variant: z.enum(["primary", "secondary"]) }),
      description: "Tıklanabilir buton.",
    },
    Image: {
      props: z.object({ caption: z.string().nullable() }),
      description: "Görsel alanı (yer tutucu). İsteğe bağlı alt yazı.",
    },
    Divider: {
      props: z.object({}),
      description: "Bölümleri ayıran yatay çizgi.",
    },
    Spacer: {
      props: z.object({ size: z.enum(["sm", "md", "lg"]) }),
      description: "Bölümler arasında boşluk.",
    },
    Footer: {
      props: z.object({ text: z.string() }),
      description: "Sayfanın alt bilgisi. Sayfada en fazla bir tane olur ve her zaman en altta durur.",
    },
  },
  actions: {},
});

export type CatalogComponent = keyof typeof catalog.data.components;
