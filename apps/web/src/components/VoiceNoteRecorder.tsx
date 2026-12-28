"use client";

import { useEffect, useRef, useState } from "react";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import { uploadVoiceNote } from "@/lib/api-client";
import { message } from "@/lib/civic";

export const VOICE_NOTE_SECONDS = 120;
// WebM/Opus (Chrome, Edge, Firefox, Android), Ogg (older Firefox), MP4 (Safari, iOS).
const RECORDING_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

type Props = {
  disabled?: boolean;
  /** Called with the uploaded recording URL, or null when it is removed. */
  onRecording: (url: string | null) => void;
  /** Called with the Whisper transcript so the form can fill in the description. */
  onTranscript: (text: string) => void;
  onBusy?: (busy: boolean) => void;
};

type Phase = "idle" | "requesting" | "recording" | "transcribing" | "ready";

export default function VoiceNoteRecorder({
  disabled = false,
  onRecording,
  onTranscript,
  onBusy,
}: Props) {
  const { tr, number, language } = useCivicLocale();
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const activeStream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const starting = useRef(false);
  const requestId = useRef(0);
  const alive = useRef(true);
  const languageRef = useRef(language);
  const onBusyRef = useRef(onBusy);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  useEffect(() => {
    onBusyRef.current = onBusy;
  }, [onBusy]);

  function stopTimer() {
    if (timer.current !== null) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }

  function releaseStream(stream?: MediaStream | null) {
    const target = stream ?? activeStream.current;
    target?.getTracks().forEach((track) => track.stop());
    if (!stream || stream === activeStream.current) {
      activeStream.current = null;
    }
  }

  useEffect(() => {
    alive.current = true; // React may run effects twice in development; re-arm after the dry run.
    return () => {
      alive.current = false;
      requestId.current += 1;
      starting.current = false;
      stopTimer();
      const currentRecorder = recorder.current;
      recorder.current = null;
      try {
        if (currentRecorder?.state === "recording") currentRecorder.stop();
      } catch {
        // Ignore browser stop errors during unmount so track cleanup still runs.
      } finally {
        releaseStream(currentRecorder?.stream);
        releaseStream();
        onBusyRef.current?.(false);
      }
    };
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    onBusy?.(
      phase === "requesting" ||
        phase === "recording" ||
        phase === "transcribing",
    );
  }, [phase, onBusy]);

  async function start() {
    if (
      disabled ||
      starting.current ||
      phase === "requesting" ||
      phase === "recording" ||
      phase === "transcribing"
    )
      return;
    setError("");
    setNotice("");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "Voice recording is not supported in this browser. Type your description instead.",
      );
      return;
    }
    const currentRequest = ++requestId.current;
    starting.current = true;
    setPhase("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (currentRequest === requestId.current) {
        starting.current = false;
        if (alive.current) {
          setPhase(preview ? "ready" : "idle");
          setError(
            "Microphone access was blocked. Allow it in your browser settings, or type your description.",
          );
        }
      }
      return;
    }

    if (!alive.current || currentRequest !== requestId.current) {
      releaseStream(stream);
      if (currentRequest === requestId.current) starting.current = false;
      return;
    }

    activeStream.current = stream;
    try {
      const type = RECORDING_TYPES.find((candidate) =>
        MediaRecorder.isTypeSupported(candidate),
      );
      const next = new MediaRecorder(
        stream,
        type ? { mimeType: type } : undefined,
      );
      const chunks: Blob[] = [];
      next.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      next.onstop = () => {
        releaseStream(stream);
        stopTimer();
        if (recorder.current === next) recorder.current = null;
        if (alive.current)
          void finish(
            new Blob(chunks, { type: next.mimeType || type || "audio/webm" }),
          );
      };
      next.start(1000);
      recorder.current = next;
      starting.current = false;
      onRecording(null);
      setPreview("");
      setSeconds(0);
      setPhase("recording");
      let elapsed = 0;
      stopTimer();
      timer.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= VOICE_NOTE_SECONDS && next.state === "recording")
          next.stop();
      }, 1000);
    } catch {
      stopTimer();
      recorder.current = null;
      releaseStream(stream);
      if (currentRequest === requestId.current) starting.current = false;
      if (alive.current) {
        setPhase(preview ? "ready" : "idle");
        setError(
          "Could not start voice recording. Try again, or type your description.",
        );
      }
    }
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function finish(recording: Blob) {
    if (!recording.size) {
      setPhase("idle");
      setError("Nothing was recorded. Try again.");
      return;
    }
    setPreview(URL.createObjectURL(recording));
    setPhase("transcribing");
    try {
      const result = await uploadVoiceNote(
        recording,
        languageRef.current === "bn" ? "bn" : "en",
      );
      if (!alive.current) return;
      onRecording(result.url);
      if (result.transcript) {
        onTranscript(result.transcript);
        setNotice(
          "Your words were added to the description. Check and correct them if needed.",
        );
      } else
        setNotice(
          result.transcription_error ||
            "No speech was recognised. Your recording is attached; add a short description.",
        );
      setPhase("ready");
    } catch (cause) {
      if (!alive.current) return;
      setPreview("");
      setPhase("idle");
      setError(message(cause));
    }
  }

  function remove() {
    onRecording(null);
    setPreview("");
    setNotice("");
    setPhase("idle");
  }

  const clock = `${number(Math.floor(seconds / 60))}:${number(seconds % 60).padStart(2, number(0))}`;
  return (
    <div className="voice-note" data-phase={phase}>
      <div className="voice-note-controls">
        {phase === "recording" ? (
          <button
            type="button"
            className="button voice-note-stop"
            onClick={stop}
          >
            <span className="voice-note-dot" aria-hidden="true" />
            {tr("Stop recording")} · {clock}
          </button>
        ) : (
          <button
            type="button"
            className="button secondary voice-note-start"
            onClick={() => void start()}
            disabled={
              disabled || phase === "requesting" || phase === "transcribing"
            }
            aria-busy={phase === "requesting" || phase === "transcribing"}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
            {tr(
              phase === "requesting"
                ? "Requesting microphone…"
                : phase === "ready"
                  ? "Record again"
                  : "Record a voice note",
            )}
          </button>
        )}
        {phase === "ready" && (
          <button
            type="button"
            className="text-link voice-note-remove"
            onClick={remove}
            disabled={disabled}
          >
            {tr("Remove voice note")}
          </button>
        )}
      </div>
      {phase === "requesting" && (
        <p className="voice-note-status" role="status">
          {tr("Waiting for microphone permission…")}
        </p>
      )}
      {phase === "recording" && (
        <p className="voice-note-status" role="status">
          {tr("Recording… speak clearly in Bangla or English.")}{" "}
          {tr("Stops automatically after 2 minutes.")}
        </p>
      )}
      {phase === "transcribing" && (
        <p className="voice-note-status" role="status">
          {tr("Converting your voice to text…")}
        </p>
      )}
      {preview && (
        <audio
          className="voice-note-preview"
          controls
          src={preview}
          aria-label={tr("Your voice note")}
        />
      )}
      {notice && phase === "ready" && (
        <p className="voice-note-status" role="status">
          {tr(notice)}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {tr(error)}
        </p>
      )}
    </div>
  );
}
