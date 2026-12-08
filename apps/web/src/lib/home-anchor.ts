import type { MouseEvent } from "react";

export function scrollToHomeSection(hrefOrHash: string): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const hashIndex = hrefOrHash.indexOf("#");
  const id = (hashIndex >= 0 ? hrefOrHash.slice(hashIndex + 1) : hrefOrHash).trim();
  if (!id) return false;
  const target = document.getElementById(id);
  if (!target) return false;
  const reducedMotion = typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  const nextHash = `#${id}`;
  if (window.location.hash !== nextHash) {
    window.history.pushState(null, "", `/${nextHash}`);
  }
  return true;
}

export function handleHomeAnchorClick(event: MouseEvent<HTMLAnchorElement>, href: string): boolean {
  if (
    !href.startsWith("/#")
    || event.defaultPrevented
    || event.button !== 0
    || event.metaKey
    || event.ctrlKey
    || event.shiftKey
    || event.altKey
  ) {
    return false;
  }
  if (typeof window === "undefined" || window.location.pathname !== "/") return false;
  if (!scrollToHomeSection(href)) return false;
  event.preventDefault();
  return true;
}
