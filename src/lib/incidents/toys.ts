import type { HazardSummary } from "./hazard";

// Toy recalls come from product-safety regulators (OPSS in the UK, CPSC in the
// US). They are browse-only: pack checks, the food health gate and MCP stay
// food-only. Everything here organises and labels the official notice; none of
// it changes what the regulator said.

/** Browse categories for toys, in display order. The first match wins. */
export const toyCategories = [
  "Baby & toddler toys",
  "Soft toys & dolls",
  "Slime, squishy & sensory",
  "Magnetic & building toys",
  "Electronic & light-up toys",
  "Dress-up & costumes",
  "Arts, crafts & science",
  "Outdoor & ride-on",
  "Other toys",
] as const;

export type ToyCategory = (typeof toyCategories)[number];

// Ordered by what a toy *is*: a light-up princess costume is dress-up, and a
// magnetic baby rattle is a baby toy. Water beads count as sensory even when
// sold as a science kit, because the hazard is the beads.
const categoryRules: Array<[Exclude<ToyCategory, "Other toys">, RegExp]> = [
  ["Dress-up & costumes", /\b(?:fancy dress|costumes?|dress[- ]up|wigs?|masks?|tiaras?|(?:children'?s|kids'?|costume) jewell?e?ry|hair ?(?:band|braid|clip)s?|vampire kit)\b/i],
  ["Baby & toddler toys", /\b(?:bab(?:y|ies)|infants?|newborns?|toddlers?|teeth(?:ing|er)s?|teethers?|rattles?|cot|crib|activity (?:gym|table|cube)|play ?gym|tummy time|pram|push[- ]?along|pull[- ]?along|busy ?boards?|montessori)\b/i],
  ["Slime, squishy & sensory", /\b(?:slime|squish(?:y|ies)?|squeez(?:e|able)|water beads?|gel beads?|expanding beads?|sensory|fidget|stress ball|putty|crystal mud|pop ?its?|needoh)\b/i],
  ["Soft toys & dolls", /\b(?:plush|soft toys?|stuffed|teddy|teddies|dolls?|puppets?|cuddly)\b/i],
  ["Magnetic & building toys", /\b(?:magnet(?:ic|s)?|building (?:blocks?|sets?|toys?|sticks?|cubes?|kits?)|construction|bricks|stacking|blocks?)\b/i],
  ["Arts, crafts & science", /\b(?:paints?|painting|crayons?|chalk|craft|colouring|coloring|drawing|science|experiment|scientific|stationery|writing tablet|sticker|play ?dough|modelling clay)\b/i],
  ["Outdoor & ride-on", /\b(?:ride[- ]on|scooters?|bikes?|bicycles?|tricycles?|trampolines?|swings?|slides?|outdoor|garden|inflatable|pool|paddling|archery|bow and arrow|sports?|balls?|kites?|play structures?|climbing|sand ?pit)\b/i],
  ["Electronic & light-up toys", /\b(?:remote[- ]control(?:led)?|rc|light[- ]?up|led|flashing|battery[- ]operated|powered|electronic|musical|drones?|projector|finger lights?|gel ball blaster|night ?light|walkie|karaoke|robots?)\b/i],
];

/** One browse category for a toy notice. `primary` is the source's product type and names; `secondary` is the description. */
export function toyCategory(primary: string, secondary = ""): ToyCategory {
  for (const text of [primary, secondary]) {
    for (const [category, pattern] of categoryRules) if (pattern.test(text)) return category;
  }
  return "Other toys";
}

// Specific words only, as for medicines: "children's" covers ages well past baby products.
const babySignals = /\b(?:infants?|babies|baby|newborns?|toddlers?|teeth(?:ing|er)s?|teethers?|rattles?|cot mobile|crib)\b/i;

export function isBabyToy(text: string): boolean {
  return babySignals.test(text);
}

// Specific hazards, most specific first. Within one sentence a magnet or button
// battery outranks the choking risk it causes.
const toyHazards: Array<[RegExp, HazardSummary]> = [
  [/\bmagnet(?:s|ic)?\b[\s\S]{0,150}\b(?:ingest|swallow|flux|small parts|internal injur)|\b(?:ingest|swallow)\w*\b[\s\S]{0,150}\bmagnets?\b|\bflux index\b|\bmagnetic flux\b/i, { kind: "other", label: "Magnet ingestion" }],
  [/\b(?:button|coin)(?:[- ]cell)? batter(?:y|ies)|\bbattery ingestion/i, { kind: "other", label: "Button battery" }],
  [/\bbatter(?:y|ies)\b[\s\S]{0,120}\b(?:access|releas|swallow|ingest|small parts)|\bbattery (?:compartment|box|cover|door)\b/i, { kind: "other", label: "Accessible batteries" }],
  [/\b(?:water|gel|expanding|expandable|hydrogel) beads?\b/i, { kind: "other", label: "Water beads" }],
  [/\bstrangulat|\bentangle|\bcords?\b[\s\S]{0,80}\b(?:length|neck|loop)|around (?:their|the|a child['’]s) neck/i, { kind: "other", label: "Strangulation risk" }],
  [/\bsuffocat|\bplastic (?:bag|film)|\bpackaging (?:bag|film)|over (?:their|the|a child['’]s) (?:mouth|nose|face)/i, { kind: "other", label: "Suffocation risk" }],
  [/\bchok|\bsmall parts?\b|\bairways?\b|lodged in the (?:mouth|throat)|\baspirat/i, { kind: "other", label: "Choking risk" }],
  [/\bdrown/i, { kind: "other", label: "Drowning risk" }],
  [/\blead\b(?! to\b)(?:[\s\S]{0,60}\b(?:paint|content|limit|poison|level|exceed|ban|coating|exposure)|\s+poisoning)|\blead (?:paint|content)|exceeds? the (?:federal )?lead/i, { kind: "other", label: "Lead" }],
  [/\bphthalates?\b/i, { kind: "other", label: "Phthalates" }],
  [/\bboron\b/i, { kind: "other", label: "Excess boron" }],
  [/\b(?:chemical|toxic|cadmium|nickel|formaldehyde|nitrosamine|benzene|asbestos|mercury|heavy metals?|chromium|barium|bisphenol|pfas)\b/i, { kind: "other", label: "Chemical risk" }],
  [/\belectric(?:al)? shock|electrocut/i, { kind: "other", label: "Electric shock" }],
  [/\bflammab|\bfire\b|\bburns?\b|\bignit|overheat|\bmelt/i, { kind: "other", label: "Fire or burns" }],
  [/\bmou?ld\b|\bmicrobiolog|\bbacteri/i, { kind: "spoilage", label: "Mould or bacteria" }],
  [/\bhearing\b|\bsound (?:pressure )?levels?\b|\bloud\b|\bnoise\b/i, { kind: "other", label: "Hearing damage" }],
  [/\beye injur|\bprojectile|\bpropelled/i, { kind: "other", label: "Eye injury" }],
];

// Vague wording, used only when no specific hazard is named anywhere.
const weakToyHazards: Array<[RegExp, HazardSummary]> = [
  [/\basphyxia|\bswallow|\bin (?:their|the|its) mouths?\b/i, { kind: "other", label: "Choking risk" }],
  [/\blacerat|\bcuts?\b|\bsharp\b|\bpunctur|\bentrap|\bcrush|\bpinch|\bfalls?\b|\btip[- ]?over|\bcrash|\binjur|\bimpact/i, { kind: "other", label: "Injury risk" }],
];

function matchToyHazard(text: string, rules = toyHazards): HazardSummary | null {
  for (const [pattern, summary] of rules) if (pattern.test(text)) return summary;
  return null;
}

const firstSentence = (text: string) => /^[\s\S]*?[.!?](?=\s|$)/.exec(text.trim())?.[0] ?? text;

/**
 * A short hazard tag for a toy notice, from the regulator's own wording. The
 * main hazard comes first: CPSC's "Due to …" title clause, then the opening
 * hazard sentence, then the rest. Product names in titles ("Fire Truck
 * Activity Board") are not read as hazards.
 */
export function classifyToyHazard({ title, hazard, summary }: { title: string; hazard?: string | null; summary?: string | null }): HazardSummary {
  const reason = /\b(?:due to|because of|because)\b([\s\S]*)$/i.exec(title)?.[1] ?? "";
  const candidates = [reason, firstSentence(hazard ?? ""), hazard ?? "", hazard ? "" : summary ?? ""];
  for (const text of candidates) {
    const found = text.trim() ? matchToyHazard(text) : null;
    if (found) return found;
  }
  for (const text of candidates) {
    const found = text.trim() ? matchToyHazard(text, weakToyHazards) : null;
    if (found) return found;
  }
  const all = `${title}\n${hazard ?? ""}\n${summary ?? ""}`;
  if (/\b(?:does not|did not|fail(?:s|ed)? to) (?:meet|comply)|non-?complian|regulations?\b|standard\b|\bviolat/i.test(all)) return { kind: "other", label: "Fails safety rules" };
  return { kind: "other", label: "See notice" };
}

// Shops and marketplaces named in toy notices. Names are matched with their
// capitals so "target" and "next" in running text are not shops.
const shopPatterns: Array<[string, RegExp]> = [
  ["Amazon", /\bAmazon(?:\.com|\.co\.uk)?\b|\bASINs?\b/],
  ["eBay", /\beBay\b/],
  ["Temu", /\bTemu\b/],
  ["SHEIN", /\bSHEIN\b|\bShein\b/],
  ["AliExpress", /\bAliExpress\b/i],
  ["Etsy", /\bEtsy\b/],
  ["TikTok Shop", /\bTikTok\b/i],
  ["Wish", /\bWish\.com\b|\bWish ID\b|\bWISH\b/],
  ["OnBuy", /\bOnBuy\b/],
  ["DHgate", /\bDHgate\b/i],
  ["Fruugo", /\bFruugo\b/],
  ["Gumtree", /\bGumtree\b/],
  ["eCrater", /\beCrater\b/i],
  ["Walmart", /\bWalmart(?:\.com)?\b/],
  ["Target", /\bTarget(?:\.com)?\b(?! (?:audience|age|market|group))/],
  ["Costco", /\bCostco\b/],
  ["Five Below", /\bFive Below\b/],
  ["Dollar General", /\bDollar General\b/],
  ["Dollar Tree", /\bDollar Tree\b/],
  ["TJ Maxx", /\bT\.?J\.? ?Maxx\b/],
  ["TK Maxx", /\bTK ?Maxx\b/],
  ["Kohl's", /\bKohl['’]s\b/],
  ["Argos", /\bArgos\b/],
  ["Smyths", /\bSmyths\b/],
  ["The Entertainer", /\bThe Entertainer\b/],
  ["B&M", /\bB ?& ?M\b/],
  ["Home Bargains", /\bHome Bargains\b/],
  ["Poundland", /\bPoundland\b/],
  ["The Range", /\bThe Range\b/],
  ["Hobbycraft", /\bHobbycraft\b/],
  ["Tesco", /\bTesco\b/],
  ["Asda", /\bAsda\b|\bASDA\b/],
  ["Sainsbury's", /\bSainsbury['’]?s\b/],
  ["Aldi", /\bAldi\b|\bALDI\b/],
  ["Lidl", /\bLidl\b|\bLIDL\b/],
  ["Primark", /\bPrimark\b/],
  ["Matalan", /\bMatalan\b/],
  ["Wilko", /\bWilko\b/],
];

/** Shops named in the text, in a fixed order so imports are stable. */
export function toyShops(text: string): string[] {
  return shopPatterns.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}

/** A cell that only names a shop ("Wish" in a marketplace column), where the running-text patterns are too strict. */
export function exactToyShop(value: string): string | null {
  const wanted = value.trim().replace(/\.$/, "").toLowerCase();
  return shopPatterns.find(([name]) => name.toLowerCase() === wanted)?.[0] ?? null;
}

// CPSC covers every consumer product and its product-type field is usually
// empty, so toy recalls are picked out from the notice wording. The toy
// standard (16 CFR 1250 / ASTM F963) is the strongest single signal.
const toyStandard = /\b(?:mandatory|federal) (?:safety )?standard for toys\b|\bregulations? for toys?\b|\btoy (?:safety )?standards?\b|\bban(?:ned)? (?:on )?toys?\b|\bsmall parts? (?:ban|regulation)/i;
const toyWords = /\btoys?\b|\bteethers?\b|\bteething\b|\brattles?\b|\bplush\b|\bstuffed animals?\b|\bdolls?\b|\bsquish(?:y|ies)\b|\bslime\b|\bfidget\b|\bwater beads?\b|\bplaysets?\b|\bplay sets?\b|\bbuilding (?:blocks|sets|toys|sticks|cubes|kits)\b|\bmagnetic (?:tiles|blocks|building|stick figures?)\b|\bstacking\b|\bpuzzles?\b|\bcrayons?\b|\bbusy ?boards?\b|\baction figures?\b|\bkids'? (?:costumes?|jewelry)\b|\bchildren['’]?s (?:costumes?|jewelry|toys?|books?)\b|\bfinger lights?\b|\bbath toys?\b|\bactivity (?:gym|cube|table)\b/i;
// Product types CPSC marks as not toys, and adult products that share toy words.
const notToys = /\(not toys?\)|\btoy haulers?\b|\badult toys?\b|\bsex toys?\b|\bdog toys?\b|\bpet toys?\b|\bcat toys?\b|\bchew toys? for (?:dogs|pets)\b/i;

export type ToyEvidence = { title: string; productTypes: string[]; productNames: string[]; hazard: string; description?: string };

/** Whether a CPSC recall is about a toy or a child's plaything. */
export function isToyRecall({ title, productTypes, productNames, hazard, description = "" }: ToyEvidence): boolean {
  const named = [title, ...productNames, ...productTypes].join("\n");
  if (productTypes.some((type) => notToys.test(type)) || notToys.test(named)) return false;
  if (productTypes.some((type) => /\btoys?\b|teething|rattles?|children['’`]?s? (?:jewelry|costume)/i.test(type))) return true;
  if (toyStandard.test(`${title}\n${hazard}`)) return true;
  return toyWords.test(named) || (toyWords.test(description) && /\bchild(?:ren)?\b|\bkids?\b/i.test(description) && /\b(?:toy|play)/i.test(description));
}
