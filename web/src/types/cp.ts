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

export interface JobSummary {
  exact: number;
  analog: number;
  not_found: number;
  review: number;
  failed_sites: string[];
}

export interface JobState {
  status: "running" | "done" | "error";
  progress: string[];
  summary: JobSummary | null;
  file: string | null;
  error: string | null;
}
