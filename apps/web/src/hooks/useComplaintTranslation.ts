"use client";

import { useEffect, useMemo, useState } from "react";
import type { Complaint } from "@/lib/civic";

type ComplaintText = Pick<Complaint, "title" | "description" | "address">;
type ModelAvailability = "available" | "downloadable" | "downloading" | "unavailable";
type LanguagePair = { sourceLanguage: string; targetLanguage: string };
type BrowserTranslator = {
  translate: (text: string, options: { signal: AbortSignal }) => Promise<string>;
  destroy: () => void;
};
type TranslatorFactory = {
  availability: (pair: LanguagePair) => Promise<ModelAvailability>;
  create: (options: LanguagePair & { signal: AbortSignal; monitor: (monitor: EventTarget) => void }) => Promise<BrowserTranslator>;
};
type TranslationState =
  | { status: "loading"; progress?: number }
  | { status: "prompt" | "unavailable" | "failed" }
  | { status: "ready"; text: ComplaintText };

const languagePair = { sourceLanguage: "en", targetLanguage: "bn" };

export function complaintTextLanguage(text: string) {
  if (/\p{Script=Bengali}/u.test(text)) return "bn";
  if (/\p{Script=Latin}/u.test(text)) return "en";
}

export function useComplaintTranslation(report: Complaint | null, enabled: boolean) {
  const { id, title = "", description = "", address = "" } = report ?? {};
  const source = useMemo(() => ({ id, title, description, address }), [id, title, description, address]);
  const shouldTranslate = enabled && [title, description, address].some(text => complaintTextLanguage(text) === "en");
  const [attempt, setAttempt] = useState(0);
  const [record, setRecord] = useState<{ source: typeof source; attempt: number; state: TranslationState }>();
  const [original, setOriginal] = useState<typeof source | null>(null);
  const state = shouldTranslate
    ? record?.source === source && record.attempt === attempt ? record.state : { status: "loading" as const }
    : null;
  const translated = state?.status === "ready";
  const showingOriginal = original === source;

  useEffect(() => {
    if (!shouldTranslate || translated) return;
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]);
    const update = (state: TranslationState) => {
      if (!request.signal.aborted) setRecord({ source, attempt, state });
    };

    async function translate() {
      const factory = (window as Window & { Translator?: TranslatorFactory }).Translator;
      let translator: BrowserTranslator | undefined;
      try {
        const availability = await factory?.availability(languagePair);
        signal.throwIfAborted();
        if (!factory || availability === "unavailable") return update({ status: "unavailable" });
        if (availability !== "available" && !navigator.userActivation?.isActive) return update({ status: "prompt" });
        update({ status: "loading" });
        translator = await factory.create({
          ...languagePair,
          signal,
          monitor(monitor) {
            monitor.addEventListener("downloadprogress", event => {
              const { loaded } = event as ProgressEvent;
              if (!signal.aborted && loaded < 1) update({ status: "loading", progress: Math.round(loaded * 100) });
            });
          },
        });
        const engine = translator;
        const [title, description, address] = await Promise.all(
          [source.title, source.description, source.address].map(async text =>
            complaintTextLanguage(text) === "en" ? (await engine.translate(text, { signal })).trim() || text : text),
        );
        signal.throwIfAborted();
        update({ status: "ready", text: { title, description, address } });
      } catch (error) {
        if (error instanceof Error && error.name === "NotAllowedError") update({ status: "prompt" });
        else update({ status: "failed" });
      } finally {
        translator?.destroy();
      }
    }

    void translate();
    return () => request.abort();
  }, [shouldTranslate, translated, source, attempt]);

  return {
    state,
    text: state?.status === "ready" && !showingOriginal ? state.text : source,
    showingOriginal,
    toggleOriginal: () => setOriginal(current => current === source ? null : source),
    retry: () => setAttempt(count => count + 1),
  };
}
