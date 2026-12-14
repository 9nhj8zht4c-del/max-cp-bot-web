import type { JobState, ParseResult, Selection } from "@/types/cp";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "max-cp-access-token";

export function getAccessToken(): string {
  return sessionStorage.getItem(TOKEN_KEY) || "";
}

export function setAccessToken(token: string): void {
  const value = token.trim();
  if (value) sessionStorage.setItem(TOKEN_KEY, value);
  else sessionStorage.removeItem(TOKEN_KEY);
}

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

function withAccessToken(init?: RequestInit): RequestInit {
  const headers = new Headers(init?.headers);
  const token = getAccessToken();
  if (token) headers.set("X-Access-Token", token);
  return { ...init, headers };
}

async function ensureOk(response: Response): Promise<void> {
  if (response.ok) return;
  let detail = `HTTP ${response.status}`;
  try {
    const body = await response.json();
    if (body.detail) detail = String(body.detail);
  } catch {
    // оставляем HTTP-код
  }
  throw new Error(detail);
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(url), withAccessToken(init));
  await ensureOk(response);
  return response.json() as Promise<T>;
}

export async function fetchHealth(): Promise<{
  ok: boolean;
  mode: string;
  version: string;
  access_required: boolean;
}> {
  return request("/api/health");
}

export async function parseRequest(
  text: string,
  client: string | null,
  previous?: ParseResult | null,
  correction?: string | null,
): Promise<ParseResult> {
  return request("/api/parse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, client, previous: previous ?? null, correction: correction ?? null }),
  });
}

export async function startJob(parse: ParseResult): Promise<string> {
  const data = await request<{ job_id: string }>("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(parse),
  });
  return data.job_id;
}

export async function fetchJob(jobId: string): Promise<JobState> {
  return request(`/api/jobs/${jobId}`);
}

export async function buildSelectedCp(
  jobId: string,
  selections: Selection[],
): Promise<{ file: string; selected: number }> {
  return request(`/api/jobs/${jobId}/cp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ selections }),
  });
}

export async function downloadFile(name: string): Promise<void> {
  const response = await fetch(
    apiUrl(`/api/files/${encodeURIComponent(name)}`),
    withAccessToken(),
  );
  await ensureOk(response);
  const objectUrl = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
