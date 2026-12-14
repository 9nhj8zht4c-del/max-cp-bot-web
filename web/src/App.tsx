import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  downloadFile,
  fetchHealth,
  fetchJob,
  getAccessToken,
  parseRequest,
  setAccessToken,
  startJob,
} from "@/lib/api";
import type { JobState, ParseResult } from "@/types/cp";

const EXAMPLE = `Тарелка десертная 20 см фарфор — 24 шт.
Бокал для вина 350 мл хрусталь — 36 шт.
Салатник 1,5 л стекло — 12 шт.
Вилка столовая нержавеющая сталь — 48 шт.`;

type Stage = "input" | "confirm" | "search" | "done";

export default function App() {
  const [mode, setMode] = useState<string | null>(null);
  const [accessRequired, setAccessRequired] = useState(false);
  const [stage, setStage] = useState<Stage>("input");
  const [text, setText] = useState("");
  const [client, setClient] = useState("");
  const [accessCode, setAccessCode] = useState(getAccessToken());
  const [parse, setParse] = useState<ParseResult | null>(null);
  const [correction, setCorrection] = useState("");
  const [showCorrection, setShowCorrection] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobState | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setMode(h.mode);
        setAccessRequired(h.access_required);
      })
      .catch(() => {
        setMode(null);
        setAccessRequired(true);
      });
  }, []);

  const stopPolling = useCallback(() => {
    if (timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => {
    if (!jobId) return;
    timer.current = setInterval(async () => {
      try {
        const state = await fetchJob(jobId);
        setJob(state);
        if (state.status !== "running") {
          stopPolling();
          setStage("done");
        }
      } catch (exc) {
        stopPolling();
        setError(exc instanceof Error ? exc.message : String(exc));
        setStage("done");
      }
    }, 1000);
    return stopPolling;
  }, [jobId, stopPolling]);

  async function handleParse(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim()) {
      setError("Вставьте текст заявки — хотя бы одну позицию.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await parseRequest(text, client.trim() || null);
      if (result.items.length === 0) {
        setError("В тексте не нашлось позиций. Оформите заявку списком товаров.");
        return;
      }
      setParse(result);
      setStage("confirm");
      setShowCorrection(false);
    } catch (exc) {
      setError(exc instanceof Error ? exc.message : String(exc));
    } finally {
      setBusy(false);
    }
  }

  async function handleCorrection() {
    if (!correction.trim() || !parse) return;
    setBusy(true);
    setError(null);
    try {
      const result = await parseRequest(text, client.trim() || null, parse, correction);
      setParse(result);
      setCorrection("");
      setShowCorrection(false);
    } catch (exc) {
      setError(exc instanceof Error ? exc.message : String(exc));
    } finally {
      setBusy(false);
    }
  }

  async function handleSearch() {
    if (!parse) return;
    setBusy(true);
    setError(null);
    setJob(null);
    try {
      const id = await startJob(parse);
      setJobId(id);
      setStage("search");
    } catch (exc) {
      setError(exc instanceof Error ? exc.message : String(exc));
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(name: string) {
    setBusy(true);
    setError(null);
    try {
      await downloadFile(name);
    } catch (exc) {
      setError(exc instanceof Error ? exc.message : String(exc));
    } finally {
      setBusy(false);
    }
  }

  function handleReset() {
    stopPolling();
    setStage("input");
    setParse(null);
    setJob(null);
    setJobId(null);
    setError(null);
    setShowCorrection(false);
    setCorrection("");
  }

  const searching = stage === "search";

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4 md:px-6">
          <div
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-lg font-extrabold text-[#1f4e79]"
          >
            КП
          </div>
          <div className="flex-1">
            <h1 className="text-lg font-bold leading-tight">КП-конструктор HoReCa</h1>
            <p className="text-sm text-primary-foreground/80">
              Заявка → позиции → поиск по поставщикам → Excel
            </p>
          </div>
          {mode === "demo" && (
            <Badge variant="secondary" className="bg-accent text-[#1f4e79] hover:bg-accent">
              Демо-режим: данные тестовые
            </Badge>
          )}
          {mode === "heuristic" && (
            <Badge variant="secondary" className="bg-accent text-[#1f4e79] hover:bg-accent">
              Боевой поиск: эвристика
            </Badge>
          )}
          {mode === "llm" && (
            <Badge variant="secondary" className="bg-accent text-[#1f4e79] hover:bg-accent">
              Боевой поиск: AI
            </Badge>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8">
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTitle>Ошибка</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {stage === "input" && (
          <Card>
            <CardHeader>
              <CardTitle>Текст заявки клиента</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleParse} className="space-y-4">
                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={"Вставьте заявку в свободной форме, например:\n" + EXAMPLE}
                  rows={10}
                  className="text-base"
                  aria-label="Текст заявки"
                />
                {accessRequired && (
                  <div className="max-w-sm space-y-1">
                    <Input
                      type="password"
                      value={accessCode}
                      onChange={(e) => {
                        setAccessCode(e.target.value);
                        setAccessToken(e.target.value);
                      }}
                      placeholder="Код доступа к приложению"
                      autoComplete="current-password"
                      aria-label="Код доступа"
                    />
                    <p className="text-xs text-muted-foreground">
                      Код выдаёт администратор; он хранится только до закрытия вкладки.
                    </p>
                  </div>
                )}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Input
                    value={client}
                    onChange={(e) => setClient(e.target.value)}
                    placeholder="Клиент (необязательно): ООО «Ресторан»"
                    className="sm:max-w-xs"
                    aria-label="Название клиента"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setText(EXAMPLE)}
                  >
                    Вставить пример
                  </Button>
                </div>
                <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">
                  {busy ? "Разбираю…" : "Разобрать заявку"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {(stage === "confirm" || searching || stage === "done") && parse && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                Позиции заявки
                <Badge variant="outline">{parse.items.length}</Badge>
                {parse.client && <Badge variant="secondary">{parse.client}</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">№</th>
                      <th className="py-2 pr-3 font-medium">Наименование</th>
                      <th className="py-2 pr-3 font-medium">Кол-во</th>
                      <th className="py-2 pr-3 font-medium">Ед.</th>
                      <th className="py-2 font-medium">Параметры</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parse.items.map((item, i) => (
                      <tr key={i} className="border-b last:border-0 odd:bg-muted/40">
                        <td className="py-2 pr-3 align-top">{i + 1}</td>
                        <td className="py-2 pr-3 align-top">{item.name}</td>
                        <td className="py-2 pr-3 align-top whitespace-nowrap">
                          {item.quantity ?? "уточнить"}
                        </td>
                        <td className="py-2 pr-3 align-top">{item.unit}</td>
                        <td className="py-2 align-top text-muted-foreground">
                          {Object.entries(item.params)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join("; ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {stage === "confirm" && (
                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap gap-3">
                    <Button onClick={handleSearch} disabled={busy}>
                      {busy ? "Запускаю…" : "Продолжить: начать поиск"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowCorrection((v) => !v)}
                      disabled={busy}
                    >
                      Исправить
                    </Button>
                    <Button variant="ghost" onClick={handleReset} disabled={busy}>
                      Отмена
                    </Button>
                  </div>
                  {showCorrection && (
                    <div className="space-y-2">
                      <Textarea
                        value={correction}
                        onChange={(e) => setCorrection(e.target.value)}
                        placeholder="Правки, например: «позиция 2 — 30 шт., убрать позицию 4»"
                        rows={3}
                        aria-label="Правки к заявке"
                      />
                      <Button
                        variant="secondary"
                        onClick={handleCorrection}
                        disabled={busy || !correction.trim()}
                      >
                        Применить правки
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {(searching || stage === "done") && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {searching ? "Поиск по поставщикам…" : "Результат"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div aria-live="polite" className="space-y-1 text-sm">
                {(job?.progress.length ? job.progress : ["Запускаю поиск…"]).map((line, i, arr) => (
                  <p
                    key={i}
                    className={i === arr.length - 1 && searching ? "font-semibold" : "text-muted-foreground"}
                  >
                    {line}
                  </p>
                ))}
              </div>

              {searching && (
                <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
                </div>
              )}

              {stage === "done" && job?.status === "done" && job.summary && (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Stat label="Найдено точно" value={job.summary.exact} />
                    <Stat label="Аналогов" value={job.summary.analog} />
                    <Stat label="Не найдено" value={job.summary.not_found} />
                    <Stat label="На проверку" value={job.summary.review} />
                  </div>
                  {job.summary.failed_sites.length > 0 && (
                    <Alert>
                      <AlertTitle>Проблемы с сайтами</AlertTitle>
                      <AlertDescription>
                        {job.summary.failed_sites.join(", ")}
                      </AlertDescription>
                    </Alert>
                  )}
                  <div className="flex flex-wrap gap-3">
                    {job.file && (
                      <Button size="lg" disabled={busy} onClick={() => void handleDownload(job.file!)}>
                        {busy ? "Скачиваю…" : `Скачать ${job.file}`}
                      </Button>
                    )}
                    <Button variant="outline" onClick={handleReset}>
                      Новая заявка
                    </Button>
                  </div>
                </>
              )}

              {stage === "done" && job?.status === "error" && (
                <>
                  <Alert variant="destructive">
                    <AlertTitle>Не удалось собрать КП</AlertTitle>
                    <AlertDescription>{job.error || "Неизвестная ошибка"}</AlertDescription>
                  </Alert>
                  <Button variant="outline" onClick={handleReset}>
                    Вернуться к заявке
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </main>

      <footer className="mx-auto max-w-5xl px-4 pb-6 text-xs text-muted-foreground md:px-6">
        Лист «КП» — для клиента (цены проставляет менеджер), лист «Анализ цен» — внутренний.
        {mode === "demo" && " В демо-режиме запросы к сайтам и LLM не выполняются."}
      </footer>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-2xl font-bold text-primary">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
