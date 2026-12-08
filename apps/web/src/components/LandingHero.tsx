"use client";

import Image from "next/image";
import Link from "next/link";
import { handleHomeAnchorClick } from "@/lib/home-anchor";
import { useApp } from "./Providers";

const shortcuts = [
  {
    href: "/complaints",
    title: ["Browse reports", "অভিযোগ দেখুন"],
    description: ["Follow issues in your area", "এলাকার সমস্যার অগ্রগতি জানুন"],
    icon: "M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v5h5M9 12h6m-6 4h6",
  },
  {
    href: "/#how-it-works",
    title: ["How it works", "কীভাবে কাজ করে"],
    description: ["From a report to a resolution", "অভিযোগ থেকে সমাধান পর্যন্ত"],
    icon: "M5 6h.01M5 12h.01M5 18h.01M10 6h9m-9 6h9m-9 6h9",
  },
  {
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
      <div className="container landing-hero-inner">
        <div className="landing-hero-copy">
          <p className="eyebrow landing-hero-eyebrow"><span aria-hidden="true" />{t("DHAKA · COMMUNITY & CITY SERVICES", "ঢাকা · নাগরিক ও নগর সেবা")}</p>
          <h1 id="landing-hero-title">{t("Better streets.", "সুন্দর পথ।")}<br /><span>{t("A better Dhaka.", "সুন্দর ঢাকা।")}</span></h1>
          <p className="landing-hero-description">{t("Report waterlogging or blocked drains, explore road conditions, and follow what happens in your neighbourhood.", "জলাবদ্ধতা বা বন্ধ ড্রেনের খবর দিন, রাস্তার অবস্থা দেখুন, আর আপনার এলাকার কাজের অগ্রগতি জানুন।")}</p>
          <div className="landing-hero-actions">
            <Link className="button hero-primary-action" href="/complaints/new">
              {t("Report an issue", "সমস্যা জানান")}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
            </Link>
            <Link
              className="button secondary hero-map-action"
              href="/#dhaka-map"
              onClick={event => handleHomeAnchorClick(event, "/#dhaka-map")}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m9 4-6 3v14l6-3 6 3 6-3V4l-6 3-6-3Zm0 0v14m6-11v14" /></svg>
              {t("Explore Dhaka map", "ঢাকার মানচিত্র দেখুন")}
            </Link>
          </div>
        </div>
        <div className="hero-illustration">
          <Image
            src="/dubsibhai-hero-3d.webp"
            alt={t("3D Dhaka streetscape with a rickshaw, a storm drain, and a blue waterlogging map pin.", "ঢাকার রাস্তার ত্রিমাত্রিক দৃশ্য। এতে একটি রিকশা, পানি নিষ্কাশনের নালা ও জলাবদ্ধতা বোঝাতে নীল ম্যাপ পিন আছে।")}
            width={1536}
            height={1024}
            sizes="(max-width: 680px) calc(100vw - 32px), (max-width: 820px) 640px, (max-width: 1360px) 48vw, 650px"
            preload
            className="hero-illustration-image"
          />
        </div>
      </div>
      <nav className="container hero-shortcuts" aria-label={t("Explore DubsiBhai", "ডুবসিভাই ঘুরে দেখুন")}>
        {shortcuts.map(({ href, title: [title, titleBn], description: [description, descriptionBn], icon }) => (
          <Link key={href} className="hero-shortcut" href={href} onClick={event => handleHomeAnchorClick(event, href)}>
            <span className="hero-shortcut-icon" aria-hidden="true">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
            </span>
            <span className="hero-shortcut-copy"><strong>{t(title, titleBn)}</strong><span>{t(description, descriptionBn)}</span></span>
            <svg className="hero-shortcut-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 18 18 6M8 6h10v10" /></svg>
          </Link>
        ))}
      </nav>
    </section>
  );
}
