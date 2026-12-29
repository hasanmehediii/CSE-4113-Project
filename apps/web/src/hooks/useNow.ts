"use client";
import { useEffect, useState } from "react";

/** Current time in seconds, refreshed so time-limited observations expire without a reload. */
export function useNow(every = 15000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = setInterval(
      () => setNow(Math.floor(Date.now() / 1000)),
      every,
    );
    return () => clearInterval(timer);
  }, [every]);
  return now;
}
