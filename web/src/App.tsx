import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ExternalLink, ImageOff, PackageCheck, Search } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  buildSelectedCp,
  downloadFile,
  fetchHealth,
  fetchJob,
  getAccessToken,
  parseRequest,
  setAccessToken,
  startJob,
} from "@/lib/api";
import type { Candidate, ItemResult, JobState, ParseResult, Selection } from "@/types/cp";

const EXAMPLE = `Тарелка десертная 20 см фарфор — 24 шт.
Бокал для вина 350 мл хрусталь — 36 шт.
Салатник 1,5 л стекло — 12 шт.
Вилка столовая нержавеющая сталь — 48 шт.`;

type Stage = "input" | "confirm" | "search" | "select" | "done";
type SelectedMap = Record<number, { site: string; candidateUrl: string }>;

const LEGACY_PARAM_KEYS = new Set(["см", "мм", "мл", "л", "d", "д"]);

function readableParams(params: Record<string, string>) {
  const canonical = Object.entries(params).filter(([key]) => !LEGACY_PARAM_KEYS.has(key));
  return canonical.length ? canonical : Object.entries(params);
}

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
  const [selected, setSelected] = useState<SelectedMap>({});
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetchHealth()
      .then((health) => {
        setMode(health.mode);
        setAccessRequired(health.access_required);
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
          setStage(state.status === "done" ? "select" : "done");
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
    setSelected({});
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

  function toggleCandidate(itemIndex: number, site: string, candidateUrl: string) {
    setSelected((current) => {
      const next = { ...current };
      if (current[itemIndex]?.candidateUrl === candidateUrl) delete next[itemIndex];
      else next[itemIndex] = { site, candidateUrl };
      return next;
    });
  }

  async function handleBuild() {
    if (!jobId) return;
    const selections: Selection[] = Object.entries(selected)
      .map(([index, choice]) => ({
        item_index: Number(index),
        site: choice.site,
        candidate_url: choice.candidateUrl,
      }))
      .sort((a, b) => a.item_index - b.item_index);
    if (!selections.length) {
      setError("Выберите хотя бы один товар. Невыбранные позиции не попадут в КП.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const built = await buildSelectedCp(jobId, selections);
      setJob((current) => current ? { ...current, file: built.file } : current);
      setStage("done");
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
    setSelected({});
    setError(null);
    setShowCorrection(false);
    setCorrection("");
  }

  const selectedCount = Object.keys(selected).length;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-5 md:px-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-primary-foreground" aria-hidden>
            <Search className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold leading-tight">Подбор товаров HoReCa</h1>
            <p className="text-sm text-muted-foreground">Рабочее место менеджера · ручной контроль каждой позиции</p>
          </div>
          {mode && (
            <Badge variant="outline" className="border-accent text-foreground">
              {mode === "demo" ? "Демо-режим" : mode === "llm" ? "Поиск с AI" : "Боевой поиск"}
            </Badge>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
        <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm" aria-label="Этапы работы">
          <Step number={1} label="Заявка" active={stage === "input" || stage === "confirm"} />
          <Step number={2} label="Поиск и подбор" active={stage === "search" || stage === "select"} />
          <Step number={3} label="Файл КП" active={stage === "done"} />
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTitle>Не удалось выполнить действие</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {stage === "input" && (
          <Card className="mx-auto max-w-4xl">
            <CardHeader>
              <CardTitle>Что нужно подобрать?</CardTitle>
              <p className="text-sm text-muted-foreground">Сервис найдёт варианты, но решение по каждому товару останется за вами.</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleParse} className="space-y-4">
                <Textarea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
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
                      onChange={(event) => {
                        setAccessCode(event.target.value);
                        setAccessToken(event.target.value);
                      }}
                      placeholder="Код доступа к приложению"
                      autoComplete="current-password"
                      aria-label="Код доступа"
                    />
                    <p className="text-xs text-muted-foreground">Код хранится только до закрытия вкладки.</p>
                  </div>
                )}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Input
                    value={client}
                    onChange={(event) => setClient(event.target.value)}
                    placeholder="Клиент (необязательно): ООО «Ресторан»"
                    className="sm:max-w-xs"
                    aria-label="Название клиента"
                  />
                  <Button type="button" variant="outline" onClick={() => setText(EXAMPLE)}>Вставить пример</Button>
                </div>
                <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">
                  {busy ? "Разбираю…" : "Разобрать заявку"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {(stage === "confirm" || stage === "search" || stage === "select") && parse && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                Позиции заявки <Badge variant="outline">{parse.items.length}</Badge>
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
                    {parse.items.map((item, index) => (
                      <tr key={index} className="border-b last:border-0 odd:bg-muted/40">
                        <td className="py-2 pr-3 align-top">{index + 1}</td>
                        <td className="py-2 pr-3 align-top">{item.name}</td>
                        <td className="whitespace-nowrap py-2 pr-3 align-top">{item.quantity ?? "уточнить"}</td>
                        <td className="py-2 pr-3 align-top">{item.unit}</td>
                        <td className="py-2 align-top text-muted-foreground">
                          {readableParams(item.params).map(([key, value]) => `${key}: ${value}`).join("; ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {stage === "confirm" && (
                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap gap-3">
                    <Button onClick={handleSearch} disabled={busy}>{busy ? "Запускаю…" : "Найти варианты"}</Button>
                    <Button variant="outline" onClick={() => setShowCorrection((value) => !value)} disabled={busy}>Исправить</Button>
                    <Button variant="ghost" onClick={handleReset} disabled={busy}>Отмена</Button>
                  </div>
                  {showCorrection && (
                    <div className="space-y-2">
                      <Textarea
                        value={correction}
                        onChange={(event) => setCorrection(event.target.value)}
                        placeholder="Например: «позиция 2 — 30 шт., убрать позицию 4»"
                        rows={3}
                        aria-label="Правки к заявке"
                      />
                      <Button variant="secondary" onClick={handleCorrection} disabled={busy || !correction.trim()}>Применить правки</Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {stage === "search" && (
          <Card className="mx-auto max-w-4xl">
            <CardHeader><CardTitle>Ищу допустимые варианты</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <div aria-live="polite" className="space-y-1 text-sm">
                {(job?.progress.length ? job.progress : ["Запускаю поиск…"]).map((line, index, lines) => (
                  <p key={index} className={index === lines.length - 1 ? "font-semibold" : "text-muted-foreground"}>{line}</p>
                ))}
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
              </div>
              <p className="text-sm text-muted-foreground">Отсеиваются другие категории и явные несоответствия объёму, диаметру, цвету и форме.</p>
            </CardContent>
          </Card>
        )}

        {stage === "select" && job?.result && (
          <>
            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Вариантов найдено" value={job.summary?.total_candidates ?? 0} />
              <Stat label="Позиций с вариантами" value={job.summary?.items_with_candidates ?? 0} />
              <Stat label="Отсеяно несовместимых" value={job.summary?.rejected ?? 0} />
              <Stat label="Выбрано вами" value={selectedCount} />
            </div>
            {job.summary && job.summary.failed_sites.length > 0 && (
              <Alert className="mb-6">
                <AlertTitle>Часть поставщиков недоступна</AlertTitle>
                <AlertDescription>{job.summary.failed_sites.join(", ")}. Остальные варианты можно выбирать.</AlertDescription>
              </Alert>
            )}
            <div className="mb-5 flex items-start gap-3 rounded-lg border bg-card p-4">
              <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <p className="text-sm text-muted-foreground">Нажмите «Выбрать» на подходящем товаре. По каждой позиции — один вариант или ни одного. Автоматический выбор отключён.</p>
            </div>
            <div className="space-y-8">
              {job.result.items.map((itemResult, itemIndex) => (
                <ItemPicker
                  key={itemIndex}
                  itemResult={itemResult}
                  itemIndex={itemIndex}
                  choice={selected[itemIndex]}
                  onToggle={toggleCandidate}
                />
              ))}
            </div>
            <div className="sticky bottom-0 z-10 -mx-4 mt-8 border-t bg-background/95 px-4 py-4 backdrop-blur md:-mx-6 md:px-6">
              <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">В КП попадут только выбранные позиции: <strong className="text-foreground">{selectedCount}</strong></p>
                <div className="flex flex-wrap gap-3">
                  <Button variant="outline" onClick={handleReset} disabled={busy}>Новая заявка</Button>
                  <Button size="lg" onClick={handleBuild} disabled={busy || selectedCount === 0}>
                    {busy ? "Формирую…" : `Сформировать КП (${selectedCount})`}
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}

        {stage === "done" && (
          <Card className="mx-auto max-w-2xl">
            <CardHeader><CardTitle>{job?.status === "error" ? "Поиск завершился ошибкой" : "КП готово"}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {job?.status === "error" ? (
                <Alert variant="destructive"><AlertTitle>Ошибка</AlertTitle><AlertDescription>{job.error || "Неизвестная ошибка"}</AlertDescription></Alert>
              ) : (
                <p className="text-sm text-muted-foreground">Файл содержит только те товары, которые вы выбрали вручную.</p>
              )}
              <div className="flex flex-wrap gap-3">
                {job?.file && (
                  <Button size="lg" disabled={busy} onClick={() => void handleDownload(job.file!)}>
                    {busy ? "Скачиваю…" : `Скачать ${job.file}`}
                  </Button>
                )}
                <Button variant="outline" onClick={handleReset}>Новая заявка</Button>
                {job?.status === "done" && job.result && (
                  <Button variant="ghost" onClick={() => setStage("select")}>Вернуться к подбору</Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-6 text-xs text-muted-foreground md:px-6">
        Лист «КП» — для клиента, лист «Анализ цен» — для внутренней работы. Цены и наличие проверяйте перед отправкой предложения.
      </footer>
    </div>
  );
}

function Step({ number, label, active }: { number: number; label: string; active: boolean }) {
  return (
    <div className={active ? "flex items-center gap-2 font-semibold text-primary" : "flex items-center gap-2 text-muted-foreground"}>
      <span className={active ? "flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground" : "flex h-6 w-6 items-center justify-center rounded-full border text-xs"}>{number}</span>
      {label}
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

function ItemPicker({
  itemResult,
  itemIndex,
  choice,
  onToggle,
}: {
  itemResult: ItemResult;
  itemIndex: number;
  choice?: { site: string; candidateUrl: string };
  onToggle: (itemIndex: number, site: string, candidateUrl: string) => void;
}) {
  const candidates = itemResult.sites.flatMap((site) =>
    site.candidates.map((candidate, index) => ({
      candidate,
      site: site.site,
      match: site.best?.candidate_index === index ? site.best : null,
    })),
  );
  const rejected = itemResult.sites.reduce((sum, site) => sum + site.rejected_count, 0);
  return (
    <section aria-labelledby={`item-${itemIndex}`}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b pb-3">
        <div>
          <h2 id={`item-${itemIndex}`} className="text-lg font-bold">{itemIndex + 1}. {itemResult.item.name}</h2>
          <p className="text-sm text-muted-foreground">
            {itemResult.item.quantity ?? "уточнить"} {itemResult.item.unit} · {candidates.length} вариантов
            {rejected > 0 ? ` · ${rejected} отсеяно как несовместимые` : ""}
          </p>
        </div>
        {choice && <Badge className="bg-primary"><Check className="mr-1 h-3 w-3" />Выбрано</Badge>}
      </div>
      {candidates.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {candidates.map(({ candidate, site, match }) => (
            <CandidateCard
              key={`${site}-${candidate.url}`}
              candidate={candidate}
              site={site}
              matchLabel={match?.match_type ?? null}
              matchDifferences={match?.differences ?? ""}
              selected={choice?.candidateUrl === candidate.url}
              onToggle={() => onToggle(itemIndex, site, candidate.url)}
            />
          ))}
        </div>
      ) : (
        <Alert><AlertTitle>Подходящих вариантов нет</AlertTitle><AlertDescription>Измените формулировку позиции или оставьте её без выбора.</AlertDescription></Alert>
      )}
    </section>
  );
}

function CandidateCard({
  candidate,
  site,
  matchLabel,
  matchDifferences,
  selected,
  onToggle,
}: {
  candidate: Candidate;
  site: string;
  matchLabel: string | null;
  matchDifferences: string;
  selected: boolean;
  onToggle: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const price = candidate.price !== null
    ? new Intl.NumberFormat("ru-RU", { style: "currency", currency: candidate.currency || "RUB", maximumFractionDigits: 2 }).format(candidate.price)
    : candidate.price_text || "Цена не указана";
  return (
    <article className={selected ? "flex flex-col rounded-lg border-2 border-primary bg-primary/5 p-4" : "flex flex-col rounded-lg border bg-card p-4"}>
      <div className="mb-3 flex gap-3">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {candidate.image_url && !imageFailed ? (
            <img src={candidate.image_url} alt={candidate.title} className="h-full w-full object-contain" loading="lazy" onError={() => setImageFailed(true)} />
          ) : <ImageOff className="h-7 w-7 text-muted-foreground" aria-label="Нет фото" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap gap-1">
            <Badge variant="secondary">{site}</Badge>
            {matchLabel && matchLabel !== "нет" && <Badge variant="outline">{matchLabel}</Badge>}
          </div>
          <h3 className="line-clamp-3 text-sm font-semibold leading-snug">{candidate.title}</h3>
          {matchDifferences && <p className="mt-1 text-xs text-muted-foreground">Проверить: {matchDifferences}</p>}
        </div>
      </div>
      <dl className="mb-4 flex-1 space-y-1 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Артикул</dt><dd className="text-right">{candidate.article || "—"}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Цена</dt><dd className="text-right font-semibold">{price}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Наличие</dt><dd className="text-right">{candidate.availability || "Не указано"}</dd></div>
      </dl>
      <div className="flex gap-2">
        <Button variant={selected ? "default" : "outline"} className="min-h-11 flex-1" onClick={onToggle} aria-pressed={selected}>
          {selected ? <><Check className="mr-1 h-4 w-4" />Выбрано</> : "Выбрать"}
        </Button>
        <Button variant="ghost" size="icon" className="min-h-11 min-w-11" asChild>
          <a href={candidate.url} target="_blank" rel="noreferrer" aria-label={`Открыть товар: ${candidate.title}`}><ExternalLink className="h-4 w-4" /></a>
        </Button>
      </div>
    </article>
  );
}
