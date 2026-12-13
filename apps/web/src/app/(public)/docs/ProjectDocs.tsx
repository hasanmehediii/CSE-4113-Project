"use client";

import Image from "next/image";
import Link from "next/link";
import { useApp } from "@/components/Providers";
import {
  architecture, features, mapSources, repository, roadmap, sections, team, workflow,
} from "./content";
import styles from "./docs.module.css";

const references = [
  ["DEVELOPMENT.md", "Developer setup", "ডেভেলপার সেটআপ"],
  ["docs/guideline/INCIDENTS.md", "Incident rules and evidence", "ঘটনা ও প্রমাণের নিয়ম"],
  ["docs/guideline/LIVE_MAP.md", "Map and road-risk guide", "মানচিত্র ও রাস্তার ঝুঁকির নির্দেশিকা"],
  ["docs/guideline/ROAD_DATASET_TRAINING.md", "Road dataset and model training", "রাস্তার ডেটাসেট ও মডেল প্রশিক্ষণ"],
  ["db/README.md", "Database schema", "ডেটাবেস স্কিমা"],
  ["TEAM_WORK_DISTRIBUTION.md", "Team responsibilities", "দলের দায়িত্ব"],
] as const;

const diagramDimensions = {
  en: { width: 1333, height: 557 },
  bn: { width: 1468, height: 570 },
} as const;

export default function ProjectDocs() {
  const { language, theme, t } = useApp();
  const localize = ([english, bangla]: readonly [string, string]) => t(english, bangla);
  const diagramSrc = `/docs/architecture.${language}${theme === "dark" ? ".dark" : ""}.svg`;

  return (
    <main id="main" className={`container ${styles.page}`}>
      <header className={styles.intro}>
        <div className={styles.introCopy}>
          <p className={styles.kicker}>
            <span className={styles.kickerDot} aria-hidden="true" />
            {t("Project documentation", "প্রকল্পের নথি")}
          </p>
          <h1>DubsiBhai</h1>
          <p className={styles.summary}>
            {t(
              "Report waterlogging and drainage issues in Dhaka and track repairs.",
              "ঢাকায় জলাবদ্ধতা ও ড্রেনেজের সমস্যা জানান এবং মেরামতের অগ্রগতি দেখুন।",
            )}
          </p>
          <div className={styles.introActions}>
            <Link className={`button small ${styles.introPrimary}`} href="/map">{t("Live map", "লাইভ মানচিত্র")} <span aria-hidden="true">→</span></Link>
            <a href={repository} className={styles.reference}>{t("View source", "সোর্স কোড")} <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <dl className={styles.introStack} aria-label={t("System stack", "সিস্টেম স্ট্যাক")}>
          <div>
            <dt>{t("Frontend", "ফ্রন্টএন্ড")}</dt>
            <dd>Next.js · React · Leaflet</dd>
          </div>
          <div>
            <dt>{t("Civic API", "সিভিক API")}</dt>
            <dd>FastAPI · Auth · Lifecycle</dd>
          </div>
          <div>
            <dt>{t("Data & Cache", "ডেটা ও ক্যাশ")}</dt>
            <dd>PostgreSQL · Redis</dd>
          </div>
          <div>
            <dt>{t("Intelligence", "মেশিন লার্নিং")}</dt>
            <dd>ML Risk · Classification</dd>
          </div>
        </dl>
      </header>

      <div className={styles.layout}>
        <aside className={styles.contents} aria-labelledby="docs-contents-heading">
          <h2 id="docs-contents-heading">{t("On this page", "এই পাতায়")}</h2>
          <ul>
            {Object.entries(sections).map(([id, label]) => (
              <li key={id}><a href={`#${id}`}>{localize(label)}</a></li>
            ))}
          </ul>
        </aside>

        <div className={styles.content}>
          <section id="architecture" aria-labelledby="docs-architecture-heading">
            <h2 id="docs-architecture-heading">{localize(sections.architecture)}</h2>
            <figure className={styles.diagram}>
              <div className={styles.diagramViewport} role="region" aria-label={t("Architecture flowchart", "সিস্টেমের ফ্লোচার্ট")} tabIndex={0}>
                <Image
                  {...diagramDimensions[language]}
                  src={diagramSrc}
                  className={styles.diagramImage}
                  alt={t(
                    "Next.js calls FastAPI, which connects to data stores, external providers and the ML service. Workers process PostgreSQL jobs for classification and project events to MongoDB.",
                    "Next.js থেকে FastAPI-তে অনুরোধ যায়। FastAPI ডেটা স্টোরেজ, বাইরের সেবা ও ML সেবা ব্যবহার করে। কর্মীরা PostgreSQL থেকে শ্রেণিবিন্যাসের জব নেয় এবং ইভেন্ট MongoDB-তে কপি করে।",
                  )}
                  unoptimized
                />
              </div>
              <figcaption className={styles.diagramCaption}>
                <span className={styles.diagramHint}>{t("Scroll sideways to explore", "পুরো চিত্র দেখতে পাশে স্ক্রল করুন")}</span>
                <a href={diagramSrc} className={styles.reference} target="_blank" rel="noopener">
                  {t("Open full-size diagram", "পূর্ণ আকারে চিত্র দেখুন")} <span aria-hidden="true">↗</span>
                </a>
              </figcaption>
            </figure>
            <details className={styles.diagramDetails}>
              <summary>{t("Read architecture details", "সিস্টেমের বিস্তারিত পড়ুন")}</summary>
              <dl className={styles.detailList}>
                <div>
                  <dt>{localize(architecture.frontend.title)}</dt>
                  <dd>{localize(architecture.frontend.description)}</dd>
                </div>
                <div>
                  <dt>{localize(architecture.api.title)}</dt>
                  <dd>
                    {t("The frontend sends REST requests to ", "ফ্রন্টএন্ড REST অনুরোধ পাঠায় ")}<code>/api/v1</code>{t(".", "-এ।")}
                    <ul>{architecture.api.responsibilities.map(item => <li key={item[0]}>{localize(item)}</li>)}</ul>
                  </dd>
                </div>
                {architecture.dependencies.map(([title, description]) => (
                  <div key={title[0]}><dt>{localize(title)}</dt><dd>{localize(description)}</dd></div>
                ))}
                {architecture.pipelines.map(({ title, stages }) => (
                  <div key={title[0]}>
                    <dt>{localize(title)}</dt>
                    <dd><ol>{stages.map(([name, description]) => (
                      <li key={name[0]}><strong>{localize(name)}</strong> · {localize(description)}</li>
                    ))}</ol></dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>

          <section id="features" aria-labelledby="docs-features-heading">
            <h2 id="docs-features-heading">{localize(sections.features)}</h2>
            <div className={styles.cards}>
              {features.map(({ title, description }) => (
                <article className={styles.card} key={title[0]}>
                  <h3>{localize(title)}</h3>
                  <p>{localize(description)}</p>
                </article>
              ))}
            </div>
          </section>

          <section id="workflow" aria-labelledby="docs-workflow-heading">
            <h2 id="docs-workflow-heading">{localize(sections.workflow)}</h2>
            <ol className={styles.steps}>
              {workflow.map(({ title, description }) => (
                <li key={title[0]}>
                  <h3>{localize(title)}</h3>
                  <p>{localize(description)}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="predictions" aria-labelledby="docs-predictions-heading">
            <h2 id="docs-predictions-heading">{localize(sections.predictions)}</h2>
            <dl className={styles.detailList}>
              {mapSources.map(({ title, description }) => (
                <div key={title[0]}>
                  <dt>{localize(title)}</dt>
                  <dd>{localize(description)}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.callout}>
              {t("The road catalog contains 16 main corridors. Their overlays cover 92 of the road-risk dataset’s 210 directed segments.", "রাস্তার তালিকায় ১৬টি প্রধান করিডর রয়েছে। মানচিত্রে সেগুলো রাস্তার ঝুঁকির ডেটাসেটের ২১০টি দিকভিত্তিক অংশের মধ্যে ৯২টিকে অন্তর্ভুক্ত করে।")}
            </p>
          </section>

          <section id="roadmap" aria-labelledby="docs-roadmap-heading">
            <h2 id="docs-roadmap-heading">{localize(sections.roadmap)}</h2>
            <ul className={styles.roadmap}>
              {roadmap.map(({ title, description }) => (
                <li key={title[0]}>
                  <h3>{localize(title)}</h3>
                  <p>{localize(description)}</p>
                </li>
              ))}
            </ul>
          </section>

          <section id="team" aria-labelledby="docs-team-heading">
            <p className={styles.kicker}>{t("Team", "দল")}</p>
            <h2 id="docs-team-heading">AI_TookMyJob</h2>
            <div className={styles.cards}>
              {team.map(({ name, role, description }) => (
                <article className={styles.card} key={name}>
                  <h3>{name}</h3>
                  <p className={styles.role}>{localize(role)}</p>
                  <p>{localize(description)}</p>
                </article>
              ))}
            </div>
          </section>

          <section id="development" aria-labelledby="docs-development-heading">
            <h2 id="docs-development-heading">{localize(sections.development)}</h2>
            <p>
              {t("The project is a monorepo with the frontend in ", "এটি একটি মনোরিপো। ফ্রন্টএন্ড ")}
              <code>apps/web</code>{t(", the civic API in ", "-এ, মূল API ")}
              <code>apps/api</code>{t(", and the ML service in ", "-এ এবং ML সেবা ")}
              <code>apps/ml-service</code>{t(". Start the full stack from the repository root with Docker Compose and the project launchers.", "-এ রয়েছে। রিপোজিটরির মূল ফোল্ডার থেকে Docker Compose ও প্রকল্পের লঞ্চার দিয়ে সব সেবা চালু করুন।")}
            </p>
            <div className={styles.commands}>
              <div><h3>Windows PowerShell</h3><pre><code>{".\\scripts\\start.ps1"}</code></pre></div>
              <div><h3>Linux</h3><pre><code>bash scripts/start.sh</code></pre></div>
            </div>
            <p className={styles.localAddresses}>
              {t("Local frontend", "লোকাল ফ্রন্টএন্ড")} <code>localhost:3000</code>
              <span aria-hidden="true">·</span> {t("API Swagger UI", "API-এর Swagger UI")} <code>localhost:8000/docs</code>
              <span aria-hidden="true">·</span> {t("ML Swagger UI", "ML-এর Swagger UI")} <code>localhost:8001/docs</code>
            </p>
            <ul className={styles.references}>
              {references.map(([file, en, bn]) => (
                <li key={file}><a className={styles.reference} href={`${repository}/blob/main/${file}`}>{t(en, bn)} <span aria-hidden="true">↗</span></a></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
