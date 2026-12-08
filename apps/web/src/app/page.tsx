"use client";
import { useEffect } from "react";
import LandingHero from "@/components/LandingHero";
import Link from "next/link";
import { useApp } from "@/components/Providers";
import DhakaMapPreview from "@/components/map/DhakaMapPreview";
import LandingCommunity from "@/components/LandingCommunity";
import { scrollToHomeSection } from "@/lib/home-anchor";

export default function HomePage() {
  const { t, user } = useApp();
  useEffect(() => {
    if (!window.location.hash) return;
    const frame = window.requestAnimationFrame(() => {
      scrollToHomeSection(window.location.hash);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return <main id="main">
    <LandingHero />
    <DhakaMapPreview />
    <section className="section container" id="how-it-works"><div className="section-heading"><div><span className="eyebrow">{t("FROM CONCERN TO ACTION", "সমস্যা থেকে সমাধানের পথে")}</span><h2>{t("A small step. A clearer path.", "ছোট পদক্ষেপে, সুন্দর পথ।")}</h2></div><p>{t("The reporting experience we’re building puts your neighbourhood at the centre.", "আপনার এলাকাকে গুরুত্ব দিয়েই তৈরি হচ্ছে আমাদের অভিযোগ ব্যবস্থা।")}</p></div>
      <div className="steps">{[
        ["01", "⌖", "Spot it. Share it.", "দেখুন। জানান।", "A blocked drain or a waterlogged street? Share the location, a photo, and what you see.", "বন্ধ ড্রেন বা জলাবদ্ধ রাস্তা? অবস্থান, ছবি ও সমস্যার বিবরণ জানান।"],
        ["02", "↗", "Connect the right people.", "পৌঁছে যাক সঠিক মানুষের কাছে।", "Help local teams understand the issue and coordinate the next step.", "স্থানীয় কর্মীদের সমস্যা বুঝতে ও পরবর্তী কাজের পরিকল্পনায় সাহায্য করুন।"],
        ["03", "✓", "Follow the difference.", "দেখুন পরিবর্তন।", "Follow updates from a reported concern through to completed work.", "অভিযোগ থেকে কাজ শেষ হওয়া পর্যন্ত অগ্রগতির খবর দেখুন।"],
      ].map(([n, icon, en, bn, desc, bdesc]) => <article className="step-card" key={n}><div className="step-top"><span className="step-icon" aria-hidden="true">{icon}</span><span>{n}</span></div><h3>{t(en, bn)}</h3><p>{t(desc, bdesc)}</p></article>)}</div>
      <p className="development-note"><span className="status-dot" />{t("Reporting, the live road map, and community work verification are available now. Automated water-level sensors are planned for a future phase.", "অভিযোগ জমা দেওয়া, লাইভ মানচিত্র ও কাজের অগ্রগতি যাচাই এখনই ব্যবহারযোগ্য। স্বয়ংক্রিয় পানির স্তর সেন্সর ভবিষ্যৎ ধাপের পরিকল্পনায় আছে।")}</p>
    </section>
    <section className="mission container" id="mission"><div className="mission-visual"><span className="eyebrow">{t("THE DHAKA WE BELIEVE IN", "আমাদের স্বপ্নের ঢাকা")}</span><div className="mission-words">{t("Less waterlogging.", "কম জলাবদ্ধতা।")}<br /><span>{t("More living.", "সচল জীবন।")}</span></div><div className="mission-lines" aria-hidden="true"><i /><i /><i /></div><span className="mission-tag">DHAKA · ঢাকা</span></div><div className="mission-copy"><span className="eyebrow">{t("OUR SHARED RESPONSIBILITY", "দায়িত্ব আমাদের সবার")}</span><h2>{t("Better streets begin with better connections.", "যোগাযোগ বাড়ুক, পথ বদলে যাক।")}</h2><p>{t("The people who live on a street know it best. DubsiBhai brings residents and service teams closer, so everyday drainage problems have a clearer path to attention.", "একটি এলাকার মানুষই সেই এলাকার সমস্যা সবচেয়ে ভালো জানেন। বাসিন্দা ও সেবাকর্মীদের মধ্যে যোগাযোগ সহজ করে ড্রেনেজ সমস্যার সমাধানের পথ তৈরি করাই ডুবসিভাইয়ের লক্ষ্য।")}</p><ul className="mission-list"><li>{t("Designed for residents and field workers", "বাসিন্দা ও মাঠপর্যায়ের কর্মীদের জন্য")}</li><li>{t("In Bangla and English, for more of us", "বাংলা ও ইংরেজিতে, সবার সুবিধার জন্য")}</li><li>{t("Built around transparency and community", "স্বচ্ছতা ও মানুষের অংশগ্রহণকে গুরুত্ব দিয়ে")}</li></ul></div></section>
    <LandingCommunity />
    <section className="section faq-section container" id="faq"><div><span className="eyebrow">{t("GOOD TO KNOW", "জেনে রাখুন")}</span><h2>{t("A few things you might be wondering.", "কিছু সাধারণ প্রশ্নের উত্তর।")}</h2></div><div className="faq-list">{[
      ["Does the map show live water levels?", "মানচিত্রে কি পানির লাইভ স্তর দেখা যায়?", "Automated water-level sensors are not connected yet. You can view citizen road reports, Open-Meteo rainfall, and synthetic road-risk scenarios on the live map.", "স্বয়ংক্রিয় পানির স্তরের সেন্সর এখনো যুক্ত হয়নি। তবে লাইভ মানচিত্রে নাগরিকদের রাস্তার অভিযোগ, Open-Meteo বৃষ্টিপাত ও রাস্তার ঝুঁকির পূর্বাভাস দেখতে পারবেন।"],
      ["Who can join DubsiBhai?", "কারা ডুবসিভাইয়ে যোগ দিতে পারবেন?", "Anyone who wants to help improve drainage and reduce waterlogging in Dhaka can create a resident account.", "ঢাকার ড্রেনেজ ব্যবস্থা উন্নত করতে ও জলাবদ্ধতা কমাতে আগ্রহী যে কেউ বাসিন্দা হিসেবে অ্যাকাউন্ট খুলতে পারেন।"],
      ["Can I report a problem right now?", "এখনই কি অভিযোগ জানাতে পারব?", "Yes. Sign in to report an issue with location and photos, explore the live map, and follow assignment and verification updates.", "হ্যাঁ। লগইন করে অবস্থান ও ছবিসহ অভিযোগ জানাতে, লাইভ মানচিত্র দেখতে এবং কাজের অগ্রগতি ও যাচাইকরণ অনুসরণ করতে পারবেন।"],
      ["Is this an emergency service?", "এটি কি জরুরি সেবা?", "No. DubsiBhai is a community project. Contact the appropriate local authority for urgent help.", "না। ডুবসিভাই একটি কমিউনিটি প্রকল্প। জরুরি প্রয়োজনে সংশ্লিষ্ট স্থানীয় কর্তৃপক্ষের সঙ্গে যোগাযোগ করুন।"],
      ["Do I need to pay to create an account?", "অ্যাকাউন্ট খুলতে কি টাকা লাগবে?", "No. Creating a DubsiBhai account is free.", "না। ডুবসিভাইয়ে বিনামূল্যে অ্যাকাউন্ট খুলতে পারবেন।"],
    ].map(([q, bq, a, ba]) => <details key={q}><summary>{t(q, bq)}<span aria-hidden="true">+</span></summary><p>{t(a, ba)}</p></details>)}</div></section>
    <section className="join-banner container"><span className="eyebrow">{t("IT STARTS WITH US", "শুরু হোক আমাদের দিয়ে")}</span><h2>{t("Let’s keep Dhaka moving.", "সচল রাখি আমাদের ঢাকা।")}</h2><p>{t("Your neighbourhood deserves a little more care. Be part of it.", "আমাদের পাড়ার যত্নে এগিয়ে আসুন। পরিবর্তনের অংশ হোন।")}</p><Link className="button" href={user ? "/account" : "/register"}>{t(user ? "Go to my account" : "Join the community", user ? "আমার অ্যাকাউন্টে যান" : "আমাদের সঙ্গে যুক্ত হোন")} ↗</Link></section>
  </main>;
}
