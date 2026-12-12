"use client";

import { useEffect, useRef, useState } from "react";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import type { ReportLocation } from "@/lib/report-location";

export interface CapturedPhoto { blob: Blob; preview: string; location: ReportLocation; capturedAt: number }

type Props = {
  disabled?: boolean;
  remaining: number;
  /** Resolves with the device's current GPS fix, or rejects with a message to show. */
  locate: () => Promise<ReportLocation>;
  onCapture: (photo: CapturedPhoto) => void;
};

const MAX_SIDE = 1600;

/**
 * Photos come only from the live camera, never from the gallery or a file, so an old
 * picture cannot be passed off as new. Each photo is stamped with the GPS fix taken
 * at the moment of capture.
 */
export default function CameraCapture({ disabled = false, remaining, locate, onCapture }: Props) {
  const { tr } = useCivicLocale();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");

  function close() {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setOpen(false);
  }
  useEffect(() => () => { stream.current?.getTracks().forEach(track => track.stop()); }, []);

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) { setError("This browser cannot open the camera. Open DubsiBhai in Chrome, Edge, Firefox or Safari on your phone."); return; }
    setStarting(true);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      setOpen(true);
    } catch {
      setError("Camera access was blocked. Allow the camera in your browser settings to add a photo.");
    } finally { setStarting(false); }
  }

  useEffect(() => {
    if (open && video.current && stream.current) {
      video.current.srcObject = stream.current;
      void video.current.play().catch(() => undefined);
    }
  }, [open]);

  async function capture() {
    const source = video.current;
    if (!source || !source.videoWidth) { setError("The camera is still starting. Try again in a moment."); return; }
    setCapturing(true);
    setError("");
    const scale = Math.min(1, MAX_SIDE / Math.max(source.videoWidth, source.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(source.videoWidth * scale);
    canvas.height = Math.round(source.videoHeight * scale);
    canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
    const capturedAt = Date.now();
    try {
      // The photo is only kept together with where it was taken.
      const [blob, location] = await Promise.all([
        new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("The photo could not be saved. Try again.")), "image/jpeg", 0.85)),
        locate(),
      ]);
      onCapture({ blob, preview: URL.createObjectURL(blob), location, capturedAt });
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally { setCapturing(false); }
  }

  return <div className="camera-capture">
    {!open && <button type="button" className="button secondary camera-open" onClick={() => void start()} disabled={disabled || starting || remaining <= 0}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11H3V8a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.5" /></svg>
      {tr(starting ? "Opening camera…" : remaining <= 0 ? "Photo limit reached" : "Take a photo now")}
    </button>}
    {open && <div className="camera-live">
      <video ref={video} className="camera-preview" playsInline muted autoPlay aria-label={tr("Live camera preview")} />
      <div className="camera-actions">
        <button type="button" className="button camera-shutter" onClick={() => void capture()} disabled={disabled || capturing}>{tr(capturing ? "Saving photo and location…" : "Capture")}</button>
        <button type="button" className="button secondary" onClick={close} disabled={capturing}>{tr("Cancel")}</button>
      </div>
    </div>}
    {error && <p className="error" role="alert">{tr(error)}</p>}
  </div>;
}
