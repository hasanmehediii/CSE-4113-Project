"use client";

import Image from "next/image";
import Link from "next/link";
import { useApp } from "./Providers";

const shortcuts = [
  {
    index: ["01", "০১"],
    href: "/complaints",
    title: ["Browse reports", "অভিযোগ দেখুন"],
    description: ["Follow issues in your area", "এলাকার সমস্যার অগ্রগতি জানুন"],
    icon: "M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v5h5M9 12h6m-6 4h6",
  },
  {
    index: ["02", "০২"],
    href: "/#how-it-works",
    title: ["How it works", "কীভাবে কাজ করে"],
    description: ["From a report to a resolution", "অভিযোগ থেকে সমাধান পর্যন্ত"],
    icon: "M5 6h.01M5 12h.01M5 18h.01M10 6h9m-9 6h9m-9 6h9",
  },
  {
    index: ["03", "০৩"],
    href: "/#community",
    title: ["Get involved", "অংশ নিন"],
    description: ["For residents and field teams", "বাসিন্দা ও মাঠকর্মীদের জন্য"],
    icon: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m16 0v-2a4 4 0 0 0-3-3.9M14 4.1a4 4 0 0 1 0 7.8M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  },
] as const;

export default function LandingHero() {
  const { t } = useApp();

  return (
    <section className="landing-hero" aria-labelledby="landing-hero-title">
      <div className="hero-bg-decor" aria-hidden="true">
        <span className="hero-grid-tile tile-a" />
        <span className="hero-grid-tile tile-b" />
        <span className="hero-grid-tile tile-c" />
      </div>
      <div className="container landing-hero-inner">
        <div className="landing-hero-copy">
          <p className="eyebrow landing-hero-eyebrow">
            <span aria-hidden="true" />
            {t("DHAKA · COMMUNITY & CITY SERVICES", "ঢাকা · নাগরিক ও নগর সেবা")}
          </p>
          <h1 id="landing-hero-title">
            {t("Better streets.", "সুন্দর পথ।")}
            <br />
            <span>{t("A better Dhaka.", "সুন্দর ঢাকা।")}</span>
          </h1>
          <p className="landing-hero-description">
            {t(
              "Report waterlogging or blocked drains, explore road conditions, and follow what happens in your neighbourhood.",
              "জলাবদ্ধতা বা বন্ধ ড্রেনের খবর দিন, রাস্তার অবস্থা দেখুন, আর আপনার এলাকার কাজের অগ্রগতি জানুন।",
            )}
          </p>
          <div className="landing-hero-actions">
            <Link className="button hero-primary-action" href="/complaints/new">
              {t("Report an issue", "সমস্যা জানান")}
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17 17 7M9 7h8v8" />
              </svg>
            </Link>
            <Link className="button secondary hero-map-action" href="/#dhaka-map">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 4-6 3v14l6-3 6 3 6-3V4l-6 3-6-3Zm0 0v14m6-11v14" />
              </svg>
              {t("Explore Dhaka map", "ঢাকার মানচিত্র দেখুন")}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14m-5-5 5 5-5 5" />
              </svg>
            </Link>
          </div>
          <p className="hero-live-note">
            <span className="status-dot" aria-hidden="true" />
            {t(
              "Free for residents · Community-reported road & drain updates",
              "বাসিন্দাদের জন্য বিনামূল্যে · এলাকাবাসীর দেওয়া রাস্তা ও ড্রেনের তথ্য",
            )}
          </p>
        </div>

        <div className="hero-illustration hero-visual-stage">
          <div className="hero-visual-aura" aria-hidden="true" />
          <div className="hero-ring hero-ring-inner" aria-hidden="true" />
          <div className="hero-ring hero-ring-outer" aria-hidden="true" />
          <span className="hero-accent-dot dot-emerald" aria-hidden="true" />
          <span className="hero-accent-dot dot-blue" aria-hidden="true" />
          <svg className="hero-sparkle sparkle-left" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z" />
          </svg>
          <svg className="hero-sparkle sparkle-top" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z" />
          </svg>

          <div className="hero-3d-wrap">
            <Image
              src="/dubsibhai-3d-hero.png"
              alt={t(
                "3D translucent water shield pin and storm drain island representing Dhaka road monitoring.",
                "ঢাকার সড়ক ও ড্রেন পর্যবেক্ষণের ত্রিমাত্রিক প্রতীকী দৃশ্য।",
              )}
              width={1024}
              height={1024}
              sizes="(max-width: 680px) calc(100vw - 48px), (max-width: 820px) 460px, (max-width: 1360px) 44vw, 520px"
              loading="eager"
              fetchPriority="high"
              className="hero-illustration-image"
            />
          </div>

          <div className="hero-float-badge hero-float-top" aria-hidden="true">
            <span className="hero-badge-pill">{t("MAP", "মানচিত্র")}</span>
            <div>
              <strong>{t("Community Road Watch", "এলাকার সড়ক নজরদারি")}</strong>
              <small>{t("Reports & drain status", "অভিযোগ ও ড্রেনের অবস্থা")}</small>
            </div>
          </div>

          <div className="hero-float-badge hero-float-bottom" aria-hidden="true">
            <span className="hero-badge-check">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <span>{t("Cleaner streets. Safer Dhaka.", "একটু যত্নে, সচল ঢাকা।")}</span>
          </div>
        </div>
      </div>

      <div
        className="hero-shortcuts-bar"
        style={{
          width: "100%",
          alignSelf: "stretch",
          background: "var(--surface)",
          borderTop: "1px solid var(--line)",
        }}
      >
        <nav className="container hero-shortcuts" aria-label={t("Explore DubsiBhai", "ডুবসিভাই ঘুরে দেখুন")}>
          {shortcuts.map(({ index: [numEn, numBn], href, title: [title, titleBn], description: [description, descriptionBn], icon }) => (
            <Link key={href} className="hero-shortcut" href={href}>
              <span className="hero-shortcut-index" aria-hidden="true">{t(numEn, numBn)}</span>
              <span className="hero-shortcut-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d={icon} />
                </svg>
              </span>
              <span className="hero-shortcut-copy">
                <strong>{t(title, titleBn)}</strong>
                <span>{t(description, descriptionBn)}</span>
              </span>
              <svg className="hero-shortcut-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 18 18 6M8 6h10v10" />
              </svg>
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}
