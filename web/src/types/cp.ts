export interface RequestItem {
  name: string;
  quantity: number | null;
  unit: string;
  params: Record<string, string>;
  search_queries: string[];
}

export interface ParseResult {
  client: string | null;
  items: RequestItem[];
}

export interface Candidate {
  site: string;
  title: string;
  url: string;
  article: string | null;
  price: number | null;
  price_text: string | null;
  currency: string;
  vat: string | null;
  availability: string | null;
  in_stock: boolean | null;
  image_url: string | null;
  collected_at: string;
}

export interface MatchResult {
  candidate_index: number | null;
  match_type: "точное" | "аналог" | "выбрано менеджером" | "нет";
  differences: string;
  confidence: number;
}

export interface SiteMatch {
  site: string;
  candidates: Candidate[];
  best: MatchResult | null;
  rejected_count: number;
  error: string | null;
}

export interface ItemResult {
  item: RequestItem;
  sites: SiteMatch[];
  selected_site: string | null;
  needs_review: boolean;
  review_reasons: string[];
}

export interface SearchResult {
  parse: ParseResult;
  items: ItemResult[];
  failed_sites: string[];
}

export interface JobSummary {
  total_candidates: number;
  items_with_candidates: number;
  rejected: number;
  failed_sites: string[];
}

export interface JobState {
  status: "running" | "done" | "error";
  progress: string[];
  summary: JobSummary | null;
  result: SearchResult | null;
  file: string | null;
  error: string | null;
}

export interface Selection {
  item_index: number;
  site: string;
  candidate_url: string;
}
