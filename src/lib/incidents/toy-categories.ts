import { opssCategoryText } from "./opss";
import { toyCategory, type ToyCategory } from "./toys";

type ToyNotice = {
  title: string;
  summary?: string | null;
  targets: ReadonlyArray<{ type: string; value: string }>;
  originalSourceData: unknown;
};

function cpscCategoryText(data: unknown): { primary: string; secondary: string } | null {
  if (!data || typeof data !== "object" || !Array.isArray((data as Record<string, unknown>).Products)) return null;
  const products = (data as { Products: Array<Record<string, unknown>> }).Products;
  const field = (key: string) => products.map((product) => typeof product[key] === "string" ? product[key] as string : "").filter(Boolean);
  return { primary: [...field("Type"), ...field("Name")].join("\n"), secondary: [...field("Description")].join("\n") };
}

/**
 * The browse category for a toy notice, from the source's product type and
 * names, then its description. Kept apart from categories.ts so browser
 * bundles do not pull in the source parsers.
 */
export function toyBrowseCategories(notice: ToyNotice): ToyCategory[] {
  const source = opssCategoryText(notice.originalSourceData) ?? cpscCategoryText(notice.originalSourceData);
  const products = notice.targets.filter((target) => target.type === "product").map((target) => target.value);
  const primary = [source?.primary ?? "", notice.title.replace(/\b(?:due to|because)\b[\s\S]*$/i, ""), ...products].join("\n");
  return [toyCategory(primary, [source?.secondary ?? "", notice.summary ?? ""].join("\n"))];
}
