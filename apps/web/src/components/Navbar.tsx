"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { civicNumber, civicText } from "@/lib/civic-i18n";
import { useApp } from "./Providers";

export default function Navbar() {
  const pathname = usePathname();
  const { t, language, setLanguage, theme, setTheme, user, unreadNotifications, refreshNotifications } = useApp();
  const [open, setOpen] = useState(false);
  const navigation = useRef<HTMLElement>(null);
  const navLinksRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ active: boolean; moved: boolean; startX: number; scrollLeft: number }>({
    active: false,
    moved: false,
    startX: 0,
    scrollLeft: 0,
  });
  const menuButton = useRef<HTMLButtonElement>(null);
  const accountHref = user ? "/account" : "/login";
  const accountText = user ? t("My account", "আমার অ্যাকাউন্ট") : t("Sign in", "লগইন");
  const inboxLabel = unreadNotifications > 0
    ? t(`Notifications, ${unreadNotifications} unread`, `বিজ্ঞপ্তি, ${civicNumber(unreadNotifications, "bn")}টি অপঠিত`)
    : t("Notifications", "বিজ্ঞপ্তি");
  const links = [
    { href: "/#dhaka-map", text: t("Dhaka map", "ঢাকার মানচিত্র") },
    { href: "/map", text: civicText("Live map", language) },
    { href: "/complaints", text: civicText("Community reports", language) },
    { href: "/complaints/new", text: civicText("Report an issue", language) },
    ...(user ? [{ href: "/community", text: civicText("My contributions", language) }] : []),
    { href: "/docs", text: t("Docs", "প্রকল্প পরিচিতি") },
  ];
  const menuLinks = [
    ...(user?.role === "citizen" ? [{ href: "/workers/apply", text: civicText("Become a worker", language) }] : []),
    ...(user?.role === "worker" ? [{ href: "/worker", text: civicText("Worker dashboard", language) }] : []),
    ...(user?.role === "admin" ? [{ href: "/admin", text: civicText("Mayor dashboard", language) }] : []),
    { href: "/#how-it-works", text: t("How it works", "যেভাবে কাজ করে") },
    { href: "/#mission", text: t("Our mission", "আমাদের লক্ষ্য") },
    { href: "/#faq", text: t("FAQs", "জিজ্ঞাসা") },
  ];

  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    void refreshNotifications();
  }, [userId, refreshNotifications]);

  useEffect(() => {
    if (!open) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    }
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !navigation.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [open]);

  return <>
    <a className="skip-link" href="#main">{t("Skip to content", "মূল অংশে যান")}</a>
    <header className="site-header">
      <nav ref={navigation} className="navbar site-navbar" aria-label={t("Main navigation", "প্রধান নেভিগেশন")}>
        <Link className="brand" href="/" aria-label="DubsiBhai" onClick={() => setOpen(false)}>
          <Image src="/logo.png" alt="" width={42} height={42} loading="eager" />
          <span>Dubsi<span className="brand-blue">Bhai</span><small>{t("Dhaka civic platform", "ঢাকার নাগরিক সেবা")}</small></span>
        </Link>
        <div
          ref={navLinksRef}
          className="nav-links"
          onPointerDown={event => {
            if (event.pointerType === "touch" || event.button !== 0) return;
            const el = navLinksRef.current;
            if (!el || el.scrollWidth <= el.clientWidth) return;
            dragState.current = { active: true, moved: false, startX: event.clientX, scrollLeft: el.scrollLeft };
          }}
          onPointerMove={event => {
            const el = navLinksRef.current;
            if (!el || !dragState.current.active) return;
            const dx = event.clientX - dragState.current.startX;
            if (!dragState.current.moved && Math.abs(dx) > 6) {
              dragState.current.moved = true;
              el.dataset.dragging = "true";
              if (!el.hasPointerCapture(event.pointerId)) el.setPointerCapture(event.pointerId);
            }
            if (dragState.current.moved) el.scrollLeft = dragState.current.scrollLeft - dx;
          }}
          onPointerUp={event => {
            const el = navLinksRef.current;
            const wasMoved = dragState.current.moved;
            dragState.current.active = false;
            if (el) {
              delete el.dataset.dragging;
              if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
            }
            if (wasMoved) {
              window.setTimeout(() => { dragState.current.moved = false; }, 0);
            }
          }}
          onPointerCancel={() => {
            dragState.current.active = false;
            if (navLinksRef.current) delete navLinksRef.current.dataset.dragging;
          }}
          onClickCapture={event => {
            if (dragState.current.moved) {
              event.preventDefault();
              event.stopPropagation();
              dragState.current.moved = false;
            }
          }}
          onWheel={event => {
            const el = navLinksRef.current;
            if (!el || el.scrollWidth <= el.clientWidth) return;
            if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
              el.scrollLeft += event.deltaY;
            }
          }}
        >
          {links.map(link => <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined} draggable={false} onClick={() => setOpen(false)}>{link.text}</Link>)}
        </div>
        <div className="nav-actions">
          <button type="button" className="language-toggle" onClick={() => setLanguage(language === "en" ? "bn" : "en")} aria-label={t("Switch to Bangla", "ইংরেজিতে দেখুন")}>
            <span lang="en" className={language === "en" ? "selected" : ""}>EN</span><span lang="bn" className={language === "bn" ? "selected" : ""}>বাংলা</span>
          </button>
          <button type="button" className="theme-toggle" aria-label={t(theme === "light" ? "Switch to dark mode" : "Switch to light mode", theme === "light" ? "ডার্ক মোড চালু করুন" : "লাইট মোড চালু করুন")} onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              {theme === "light" ? <path d="M21 13a8.5 8.5 0 0 1-10-10 9 9 0 1 0 10 10Z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>}
            </svg>
          </button>
          {user && <Link className="nav-notifications" href="/notifications" aria-label={inboxLabel} onClick={() => setOpen(false)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
            {unreadNotifications > 0 && <span className="nav-badge" aria-hidden="true">{civicNumber(unreadNotifications, language)}</span>}
          </Link>}
          <Link className="button small nav-login" href={accountHref} onClick={() => setOpen(false)}>{accountText}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg></Link>
          <button ref={menuButton} type="button" className="menu-toggle" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? t("Close menu", "মেনু বন্ধ করুন") : t("Open menu", "মেনু খুলুন")} onClick={() => setOpen(previous => !previous)}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">{open ? <path d="m6 6 12 12M6 18 18 6" /> : <path d="M4 6h16M4 12h16M4 18h16" />}</svg>
          </button>
        </div>
        <div className="mobile-nav" id="mobile-nav" hidden={!open}>
          <div className="header-menu-primary">
            {links.map(link => <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.text}</Link>)}
            {user && <Link href="/notifications" onClick={() => setOpen(false)}>{t("Notifications", "বিজ্ঞপ্তি")}{unreadNotifications > 0 ? ` (${civicNumber(unreadNotifications, language)})` : ""}</Link>}
          </div>
          {menuLinks.map(link => <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.text}</Link>)}
          <Link className="header-menu-account" href={accountHref} onClick={() => setOpen(false)}>{accountText}</Link>
        </div>
      </nav>
    </header>
  </>;
}
