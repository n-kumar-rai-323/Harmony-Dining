export interface TemplateVariantGroup {
  key: string;
  name: string;
  values: string[];
}

export interface TemplateItem {
  key: string;
  name: string;
  /** Exact source-document lines this entry came from, in document order. */
  source: string[];
  /** Variant groups used; `values` restricts to a subset of the group's values. */
  variantGroups?: { group: string; values?: string[] }[];
}

export interface TemplateSubcategory {
  key: string;
  name: string;
  /** true = organisational suggestion, not a heading in the source document. */
  suggested?: boolean;
  /** Source heading line, if the document has one. */
  heading?: string;
  items: TemplateItem[];
}

export interface TemplateCategory {
  key: string;
  name: string;
  groupKey: string;
  heading?: string;
  items?: TemplateItem[];
  subcategories?: TemplateSubcategory[];
}

export interface MenuTemplate {
  key: string;
  version: number;
  name: string;
  description: string;
  /** Business-specific templates must never be applied unless chosen explicitly. */
  tenantSpecific: boolean;
  variantGroups: TemplateVariantGroup[];
  categories: TemplateCategory[];
  corrections?: { from: string; to: string }[];
  reviewNotes?: string[];
}
