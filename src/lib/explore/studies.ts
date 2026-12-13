import { type Country, type Place, places, countries, normal } from "./model";

export type Event = {
  date: string;
  country: Country;
  origin?: Place;
  distribution?: Place;
  title: string;
  detail: string;
  url: string;
  product: string;
  links: [string, string][];
};
export type Study = {
  id: string;
  title: string;
  category: string;
  intro: string;
  caveat: string;
  events: Event[];
  index?: string;
};
export const studies: Study[] = [
  {
    id: "cucumbers",
    title: "From cucumbers to sushi",
    category: "Food poisoning",
    intro:
      "What links a sushi roll to a family gyro kit? The ingredient in the tzatziki also appears in the FDA’s investigation of cucumbers grown in Sonora, Mexico.",
    caveat: "The FDA groups the recalls together. That does not show that every product used the same distributor.",
    events: [
      {
        date: "2024-11-27",
        country: "US",
        title: "SunFed announces a recall",
        origin: "MX",
        detail: "The notice identifies Agrotato as the grower. The FDA published the announcement the following day.",
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/sunfed-produce-llc-recalls-whole-fresh-american-cucumbers-because-possible-health-risks-due?permalink=3EA71799CD093B868C0EA5423E6295069C7005CCA9E44CB3DAA6641E32911A90",
        product: "Whole cucumbers",
        links: [
          ["SunFed Produce", "Recalling firm"],
          ["Agrotato", "Grower"],
        ],
      },
      {
        date: "2024-11-28",
        country: "CA",
        title: "Canada issues an advisory",
        distribution: "CA",
        detail: "The agency cites the US announcement and notes shipments to Canada.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/sunfed-produce-llc-recalls-whole-fresh-american-cucumbers-due-salmonella",
        product: "Whole cucumbers",
        links: [["SunFed Produce", "Named firm"]],
      },
      {
        date: "2024-12-02",
        country: "CA",
        title: "A recall warning follows",
        detail: "The Canadian agency dates the original field cucumber warning to 2 December.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/sunfed-brand-field-cucumbers-and-slicer-cucumbers-recalled-due-salmonella",
        product: "Field cucumbers",
        links: [["SunFed", "Brand"]],
      },
      {
        date: "2024-12-03",
        country: "US",
        title: "Walmart names 34 Texas stores",
        distribution: "US",
        detail:
          "Walmart links selected packs of sliced cucumbers to SunFed. The FDA published this announcement on 4 December.",
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/walmart-inc-recalls-marketside-fresh-cut-cucumber-slices-34-texas-stores-because-possible-health",
        product: "Fresh cut cucumber slices",
        links: [
          ["Marketside", "Brand"],
          ["Walmart", "Retailer"],
          ["SunFed Produce", "Supplier"],
        ],
      },
      {
        date: "2024-12-04",
        country: "CA",
        title: "Slicer cucumbers added",
        detail:
          "Both products carry PLU 4062. The sales window ends on 29 November for field cucumbers and 4 December for slicers.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/sunfed-brand-field-cucumbers-and-slicer-cucumbers-recalled-due-salmonella",
        product: "Slicer cucumbers",
        links: [
          ["SunFed", "Brand"],
          ["PLU 4062", "Produce code"],
        ],
      },
      {
        date: "2024-12-04",
        country: "US",
        title: "Sushi joins the investigation",
        detail: "Yummi Sushi names SunFed and Kroger. The FDA posted the company announcement on 5 December.",
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/yummi-sushi-llc-voluntarily-recalls-cucumber-products-because-possible-health-risk",
        product: "Sushi with cucumber",
        links: [
          ["Yummi Sushi", "Named firm"],
          ["Kroger", "Retailer"],
          ["SunFed Produce", "Named firm"],
        ],
      },
      {
        date: "2024-12-09",
        country: "US",
        title: "A family meal kit enters the record",
        detail:
          "The company says the recall in stores began on 6 December. The notice identifies cucumber in the tzatziki. The FDA posted it on 10 December.",
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/resers-fine-foods-inc-recalls-select-lots-sprouts-farmers-market-gyro-family-kits-due-potential",
        product: "Gyro family kit",
        links: [
          ["Reser’s Fine Foods", "Supplier"],
          ["Sprouts Farmers Market", "Retailer"],
        ],
      },
      {
        date: "2024-12-13",
        country: "CA",
        title: "Two provinces named",
        distribution: "CA",
        detail:
          "The agency specifies Nova Scotia and Newfoundland and Labrador in its distribution update. The date describes the edit.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/sunfed-brand-field-cucumbers-and-slicer-cucumbers-recalled-due-salmonella",
        product: "Field and slicer cucumbers",
        links: [["SunFed", "Brand"]],
      },
    ],
    index:
      "https://www.fda.gov/safety/major-product-recalls/2024-recalls-food-products-associated-americanslicer-whole-cucumbers-grown-agrotato-sa-de-cv-sonora",
  },
  {
    id: "mustard",
    title: "How mustard reached a jar of pickle",
    category: "Allergens",
    intro: "An alert about peanut in mustard extended to foods that do not have mustard in their name.",
    caveat: "Sharing the same alert does not establish that the brands shared a factory.",
    events: [
      {
        date: "2024-09-20",
        country: "IE",
        title: "Irish authorities report a UK warning",
        origin: "IN",
        distribution: "UK",
        detail: "Ireland reports receiving information about mustard imported into the UK from India.",
        url: "https://www.fsai.ie/news-and-alerts/latest-news/fsai-issues-precautionary-warning-for-consumers-wi",
        product: "Mustard flour and powder",
        links: [["FSAI", "Publisher"]],
      },
      {
        date: "2024-10-16",
        country: "UK",
        title: "A supplier issues a withdrawal",
        detail: "The document lists seasonings and spice blends as well as mustard itself.",
        url: "https://www.food.gov.uk/sites/default/files/media/document/Withdrawal%20Notice%2016.10.24.pdf#page=1",
        product: "Mustard and spice blends",
        links: [["FGS Ingredients", "Issuing company"]],
      },
      {
        date: "2024-11-14",
        country: "UK",
        title: "Update 15 adds ground mustard",
        detail: "The UK agency marks the product as an addition to its existing alert.",
        url: "https://alerts.food.gov.uk/news-alerts/alert/FSA-AA-51-2024-update-15",
        product: "Ground mustard",
        links: [["Breckles Wholefoods", "Brand"]],
      },
      {
        date: "2024-11-15",
        country: "UK",
        title: "Update 16 adds a pickle",
        detail: "Look for a 198 g jar. This edition also points readers to a second alert series.",
        url: "https://alerts.food.gov.uk/news-alerts/alert/FSA-AA-51-2024-UPDATE-16",
        product: "Great Yorkshire Pickle",
        links: [["Bettys", "Brand"]],
      },
    ],
  },
  {
    id: "waffles",
    title: "One factory, many breakfast brands",
    category: "Food poisoning",
    intro: "A recall of selected waffles expanded to pancakes and more waffles made at the same facility.",
    caveat: "The company describes one facility without naming every supplier involved.",
    events: [
      {
        date: "2024-10-18",
        country: "US",
        title: "Selected frozen waffles recalled",
        detail: "The first announcement identifies a subset of the company’s waffle products.",
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/treehouse-foods-announces-voluntary-recall-certain-waffle-products-due-potential-listeria",
        product: "Frozen waffles",
        links: [["TreeHouse Foods", "Recalling firm"]],
      },
      {
        date: "2024-10-21",
        country: "CA",
        title: "Canada issues its warning",
        detail: "The Canadian record lists multiple supermarket brands. The date comes from its change history.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/various-brands-frozen-waffles-and-pancakes-recalled-due-listeria-monocytogenes",
        product: "Frozen waffles",
        links: [
          ["TreeHouse Foods", "Recalling firm"],
          ["Compliments", "Brand"],
        ],
      },
      {
        date: "2024-10-22",
        country: "US",
        title: "Pancakes added to the recall",
        detail:
          "TreeHouse expands the scope to products from one facility still within shelf life. The FDA posted the announcement on 23 October.",
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/treehouse-foods-announces-expansion-voluntary-recall-include-all-waffle-and-pancake-products-due",
        product: "Waffles and pancakes",
        links: [
          ["TreeHouse Foods", "Manufacturer"],
          ["Schnucks", "Brand"],
        ],
      },
      {
        date: "2024-10-22",
        country: "CA",
        title: "Canadian product information updated",
        detail: "The Canadian warning lists Great Value and Compliments among the brands affected.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/various-brands-frozen-waffles-and-pancakes-recalled-due-listeria-monocytogenes",
        product: "Waffles and pancakes",
        links: [
          ["Great Value", "Brand"],
          ["Compliments", "Brand"],
        ],
      },
    ],
  },
  {
    id: "camembert",
    title: "Two cheeses, one approval mark",
    category: "Food poisoning",
    intro:
      "Two French notices carry the same approval mark and different barcodes. That distinction matters when searching by manufacturer.",
    caveat: "The mark is evidence on these labels. It does not bring every product bearing that mark into the recall.",
    events: [
      {
        date: "2025-08-09",
        country: "FR",
        title: "A 250 g camembert",
        detail: "The notice identifies the product by barcode 4052917781233 and sets a date limit of 14 August 2025.",
        url: "https://rappel.conso.gouv.fr/affichettepdf/19318/interne",
        product: "Chêne d’Argent camembert",
        links: [
          ["FR 23.117.001 CE", "Approval mark"],
          ["Lidl France", "Distributor"],
        ],
      },
      {
        date: "2025-08-09",
        country: "FR",
        title: "A second barcode on the same day",
        detail: "The other 250 g cheese carries barcode 4334035513096. Its notice shows the same approval mark.",
        url: "https://rappel.conso.gouv.fr/affichettePDF/19319/Interne",
        product: "Camembert tripartite",
        links: [
          ["FR 23.117.001 CE", "Approval mark"],
          ["Lidl France", "Distributor"],
        ],
      },
    ],
  },
  {
    id: "ice-cream",
    title: "The plant code on an ice cream cake",
    category: "Food poisoning",
    intro:
      "Two cake brands appear in one manufacturer’s product list. The plant identifiers help readers distinguish the relevant packs.",
    caveat: "The listed dates and codes differ by product. Follow each row of the original list separately.",
    events: [
      {
        date: "2024-06-24",
        country: "US",
        title: "A manufacturer recalls multiple brands",
        detail: "The public announcement identifies the company in Maryland and explains the scope.",
        url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/totally-cool-inc-recalls-all-ice-cream-products-because-possible-health-risk",
        product: "Frozen desserts",
        links: [["Totally Cool", "Manufacturer"]],
      },
      {
        date: "2024-06-26",
        country: "US",
        title: "Four printed forms of a plant code",
        detail: "The list includes 24-65 and 24-0065 among the forms for Friendly’s cakes.",
        url: "https://www.fda.gov/files/recalls/published/totally_cool_table_list_v3.508.pdf",
        product: "Celebration ice cream cake",
        links: [
          ["24-0065", "Plant code"],
          ["Friendly’s", "Brand"],
        ],
      },
      {
        date: "2024-06-26",
        country: "US",
        title: "The same code on a second brand",
        detail: "Abilyn’s cakes have a separate entry with their own lot details.",
        url: "https://www.fda.gov/files/recalls/published/totally_cool_table_list_v3.508.pdf",
        product: "Vanilla and chocolate ice cream cake",
        links: [
          ["24-0065", "Plant code"],
          ["Abilyn’s Frozen Bakery", "Brand"],
        ],
      },
    ],
  },
  {
    id: "coconut",
    title: "An Australian recall reaches Hong Kong",
    category: "Allergens",
    intro:
      "The Australian notice covers several sizes and flavours of coconut yoghurt. Hong Kong published its own information about imports.",
    caveat: "A listed export market gives no assurance that every product in the original notice was sold there.",
    events: [
      {
        date: "2025-08-21",
        country: "AU",
        title: "Coconut yoghurt recalled",
        detail: "The notice concerns milk omitted from the label. The page records a further update on 22 August.",
        url: "https://www.foodstandards.gov.au/food-recalls/recall-alert/updated-22082025-cocobella-cocobella-coconut-yoghurt-products-various",
        product: "Coconut yoghurt",
        links: [["Cocobella", "Brand"]],
      },
      {
        date: "2025-08-23",
        country: "HK",
        title: "Hong Kong reports imports",
        distribution: "HK",
        detail: "The centre cites the Australian notice and says some products reached the local market.",
        url: "https://www.cfs.gov.hk/english/rc/subject/files/20250823_1.pdf#page=3",
        product: "Coconut yoghurt",
        links: [["Cocobella", "Brand"]],
      },
    ],
  },
  {
    id: "plant-drinks",
    title: "Two brands and a four-digit code",
    category: "Food poisoning",
    intro: "The Canadian notice combines a best-before cutoff with a code on refrigerated plant drinks.",
    caveat: "A brand match alone cannot identify the cartons in this notice.",
    events: [
      {
        date: "2024-07-08",
        country: "CA",
        title: "An almond drink under a store label",
        detail: "The product code must include 7825. The listed best-before limit is 4 October 2024.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/various-silk-and-great-value-brand-plant-based-refrigerated-beverages-recalled-due",
        product: "Original almond beverage",
        links: [
          ["Great Value", "Brand"],
          ["7825", "Product code fragment"],
        ],
      },
      {
        date: "2024-07-08",
        country: "CA",
        title: "A second product line",
        detail: "The same code condition appears on Silk drinks, each listed with a separate barcode.",
        url: "https://recalls-rappels.canada.ca/en/alert-recall/various-silk-and-great-value-brand-plant-based-refrigerated-beverages-recalled-due",
        product: "Almond and coconut drink",
        links: [
          ["Silk", "Brand"],
          ["7825", "Product code fragment"],
        ],
      },
    ],
  },
  {
    id: "salad",
    title: "A salad’s country of origin",
    category: "Food poisoning",
    intro: "Singapore’s agency names an importer and a country of origin in its salad notice.",
    caveat: "An importer and a grower have different roles. The notice identifies no individual farm.",
    events: [
      {
        date: "2025-08-21",
        country: "SG",
        title: "An importer receives a recall direction",
        origin: "AU",
        detail: "The agency gives Australia as origin and 23 August as the best-before date for the salad mix.",
        url: "https://www.sfa.gov.sg/news-publications/newsroom/2025/recall-of-coolibah-herbs-gourmet-salad-mix-due-to-exceeding-levels-of-bacillus-cereus",
        product: "Gourmet salad mix",
        links: [
          ["Coolibah Herbs", "Brand"],
          ["Freshmart Singapore", "Importer"],
        ],
      },
    ],
  },
  {
    id: "smoked-salmon",
    title: "One name, several batches",
    category: "Food poisoning",
    intro: "An Irish warning separates hot-smoked salmon products by pack size, use-by date and batch.",
    caveat: "A use-by date from one row cannot be applied to every pack in this alert.",
    events: [
      {
        date: "2025-02-20",
        country: "IE",
        title: "Ireland publishes alert 2025.11",
        detail: "The authority distinguishes specific batches of organic salmon from the wider range.",
        url: "https://www.fsai.ie/news-and-alerts/food-alerts/recall-of-specific-batches-of-various-burren-smoke",
        product: "Organic hot-smoked salmon",
        links: [["Burren Smokehouse", "Brand"]],
      },
    ],
  },
  {
    id: "spice-mixes",
    title: "Five batches across three spice mixes",
    category: "Allergens",
    intro:
      "The New Zealand notice lists three different blends. One batch belongs to butter chicken seasoning and two each to curry powder and garam masala.",
    caveat: "The company is named as a contact. This alone does not establish the factory.",
    events: [
      {
        date: "2024-11-15",
        country: "NZ",
        title: "Three blends listed separately",
        detail:
          "The review date is shown here. The 38 g seasoning carries batch 8594, while the curry powder lists 8206 and 8689.",
        url: "https://www.mpi.govt.nz/food-safety-home/food-recalls-and-complaints/recalled-food-products/mrs-rogers-brand-spice-products",
        product: "Butter chicken, curry and garam masala blends",
        links: [
          ["Mrs Rogers", "Brand"],
          ["Rogers Distribution", "Contact"],
        ],
      },
    ],
  },
  {
    id: "camping",
    title: "A camping meal sold online",
    category: "Allergens",
    intro: "The Australian notice identifies both camping shops and online purchases.",
    caveat: "A sales channel does not identify the store where a particular pack was purchased.",
    events: [
      {
        date: "2024-12-03",
        country: "AU",
        title: "One batch named",
        detail:
          "The Australian agency identifies a 200 g meal from batch 504694 and a best-before date in October 2027.",
        url: "https://www.foodstandards.gov.au/food-recalls/recall-alert/track-meals-pty-ltd-slow-cooked-australian-steak-200g",
        product: "Slow cooked steak",
        links: [["On Track Meals", "Recalling firm"]],
      },
    ],
  },
  {
    id: "matcha",
    title: "The date limit on a matcha biscuit",
    category: "Allergens",
    intro: "A Victorian grocery recall specifies an inclusive best-before limit rather than a single batch.",
    caveat: "The named product, size, market and dates define the scope.",
    events: [
      {
        date: "2026-09-11",
        country: "AU",
        title: "Three allergens named",
        distribution: "AU",
        detail: "An 80 g pack sold through Asian groceries in Victoria is listed up to and including 25 February 2027.",
        url: "https://www.foodstandards.gov.au/food-recalls/recall-alert/alog-australian-wholesalers-pty-ltd-red-hat-cookia-matcha-chocolate",
        product: "Cookia matcha chocolate",
        links: [
          ["Red Hat", "Brand"],
          ["Alog Australian Wholesalers", "Recalling firm"],
        ],
      },
    ],
  },
];

export function byId(id: string) {
  return studies.find((s) => s.id === id);
}
export const evidence = studies.flatMap((study) => study.events.map((event, step) => ({ study, event, step })));
export function searchEvidence(text: string, country?: Country) {
  const term = normal(text);
  return evidence.filter(
    ({ study, event }) =>
      (!country || event.country === country) &&
      normal(
        [
          study.title,
          study.category,
          study.intro,
          countries[event.country],
          event.origin && places[event.origin],
          event.distribution && places[event.distribution],
          event.title,
          event.detail,
          event.product,
          ...event.links.flat(),
        ].join(" "),
      ).includes(term),
  );
}
export const entityId = (name: string) =>
  normal(name)
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
export const names = Array.from(new Set(evidence.flatMap(({ event }) => event.links.map(([name]) => name))));
