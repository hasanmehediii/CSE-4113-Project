// Issue #21: live updates, complaint counts and the 60-minute forecast on the real stack.
// Set E2E_MAP_SHOTS=<folder> to save the screenshots used in docs/guideline/LIVE_MAP.md.
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { API_URL, account, compose } from "./stack";

const ROAD = {
  id: "dhaka-mirpur-central",
  name: "Mirpur Road · Shyamoli–Science Lab",
};
const layer = (page: Page, name: string) =>
  page.locator(".road-mode-tabs").getByRole("button", { name }).click();
const row = (page: Page, name = ROAD.name) =>
  page.locator(".road-status-row", { hasText: name });

async function shot(page: Page, name: string) {
  if (!process.env.E2E_MAP_SHOTS) return;
  await page.setViewportSize({ width: 1366, height: 1250 }); // the whole board, with its legend
  await page.locator(".city-map-board").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500); // street tiles
  await page
    .locator(".city-map-board")
    .screenshot({ path: path.join(process.env.E2E_MAP_SHOTS, `${name}.png`) });
}

/** Change this road's reports in the isolated database, for example to skip four hours. */
function changeReports(values: string) {
  compose(["exec", "-T", "api", "uv", "run", "--no-sync", "python", "-"], {
    input: `
import os
from sqlalchemy import update
from app.db.session import session_factory
from app.models.civic import Complaint
assert os.environ.get("E2E_ISOLATED_STACK") == "1"
with session_factory()() as db:
    db.execute(update(Complaint).where(Complaint.road_id == "${ROAD.id}").values(${values}))
    db.commit()
`,
  });
}

async function send(
  page: Page,
  kind: "bad" | "good" | "complaint",
  details: string,
) {
  const form = page.locator(".road-selection");
  if (
    await form.getByRole("button", { name: "Add another update" }).isVisible()
  )
    await form.getByRole("button", { name: "Add another update" }).click();
  if (kind === "complaint")
    await form.getByRole("button", { name: "File a complaint" }).click();
  else
    await form
      .getByRole("button", {
        name: kind === "bad" ? "Blocked / difficult" : "Clear / passable",
      })
      .click();
  await form.locator("textarea").fill(details);
  await form.locator('button[type="submit"]').click();
  await expect(form.getByText("Your update is on the map.")).toBeVisible();
}

test("live updates expire, complaint counts match, and the forecast can fail alone", async ({
  page: observer,
  browser,
  request,
}) => {
  // A kept stack may still hold reports from an earlier run.
  changeReports(
    'status="resolved", created_at=Complaint.created_at - 48 * 3600, updated_at=Complaint.updated_at - 48 * 3600',
  );
  const errors: string[] = [];
  observer.on("pageerror", (error) => errors.push(error.message));
  let loads = 0;
  observer.on("load", () => {
    loads += 1;
  });
  await observer.goto("/map");
  const loaded = loads;

  const context = await browser.newContext();
  const reporter = await context.newPage();
  reporter.on("pageerror", (error) => errors.push(error.message));
  await reporter.goto("/login");
  await reporter.locator("#email").fill(account("reporter").email);
  await reporter.locator("#password").fill(process.env.E2E_PASSWORD!);
  await reporter.getByRole("button", { name: "Sign in", exact: true }).click();
  await reporter.waitForURL((url) => !url.pathname.startsWith("/login"));
  await reporter.goto("/map");
  await layer(reporter, "Road updates");
  await reporter.locator(".city-map-road", { hasText: ROAD.name }).click();

  await test.step("a road update, then a clear update, reach another open map without a reload", async () => {
    await layer(observer, "Traffic & water");
    await observer
      .locator(".road-status-panel")
      .getByRole("button", { name: "Waterlogging", exact: true })
      .click();
    await send(
      reporter,
      "bad",
      "Synthetic browser test: water is standing here.",
    );
    await expect(row(observer).locator(".road-status-badge")).toHaveText(
      "Reported",
    );
    await expect(row(observer)).toContainText("Last observed:");
    await send(
      reporter,
      "good",
      "Synthetic browser test: the water has drained.",
    );
    await expect(row(observer).locator(".road-status-badge")).toHaveText(
      "Reported clear",
    );
    await expect(row(observer)).toContainText("until");
    await shot(observer, "map-live-updates");
  });

  await test.step("the observation expires", async () => {
    changeReports("created_at=Complaint.created_at - 4 * 3600");
    await expect(row(observer).locator(".road-status-badge")).toHaveText(
      "Stale",
    );
    expect(loads).toBe(loaded);
  });

  await test.step("the count, legend and road details agree in English and Bangla", async () => {
    await send(
      reporter,
      "complaint",
      "Synthetic browser test: the road is flooded.",
    );
    await layer(observer, "Complaint counts");
    await expect(row(observer)).toContainText(
      "Reports: 1 · Repair jobs: 1 · Range 1–2",
    );
    await expect(row(observer, "Gulshan Avenue")).toContainText(
      "Reports: 0 · Repair jobs: 0 · Range 0",
    );
    await expect(
      observer.locator(".city-map-board-footer .map-legend"),
    ).toContainText("1–2");
    await row(observer).click();
    await expect(observer.locator(".road-selection .road-facts")).toContainText(
      "Reports: 1 · Repair jobs: 1",
    );
    await shot(observer, "map-complaint-counts");
    await observer.locator(".language-toggle").click();
    await expect(row(observer)).toContainText(
      "অভিযোগ: ১ · মেরামতের কাজ: ১ · সীমা ১–২",
    );
    await expect(
      observer.locator(".city-map-board-footer .map-legend"),
    ).toContainText("১–২");
    await observer.locator(".language-toggle").click();
    await observer
      .getByRole("button", { name: "Close road selection" })
      .click();
  });

  await test.step("two roads at two Dhaka times, with source, version and evaluation", async () => {
    await layer(observer, "Next 60 minutes");
    await observer
      .locator(".road-next-hour")
      .getByRole("button", { name: "Traffic jam" })
      .click();
    const facts = observer.locator(".road-forecast-facts");
    await expect(facts).toContainText("Synthetic road history");
    await expect(facts).toContainText("road-forecast-60m-v1-");
    await expect(facts).toContainText("road-by-hour average");
    await observer.getByRole("button", { name: "Another time" }).click();
    const tomorrow = new Date(Date.now() + 30 * 3600_000)
      .toISOString()
      .slice(0, 10);
    const read = async (time: string, target: string) => {
      await observer
        .locator('.road-next-hour input[type="datetime-local"]')
        .fill(`${tomorrow}T${time}`);
      await observer.getByRole("button", { name: "Show forecast" }).click();
      await expect(facts.locator("div").first()).toContainText(target);
      return Promise.all(
        [ROAD.name, "Airport Road · Airport–Kakoli"].map(async (name) =>
          parseInt(
            (await row(observer, name)
              .locator(".road-status-badge")
              .textContent())!,
          ),
        ),
      );
    };
    const night = await read("02:30", "03:30");
    const evening = await read("17:30", "18:30");
    console.log(
      `[e2e] traffic forecast for Mirpur, Airport: 03:30 ${night.join("%, ")}% · 18:30 ${evening.join("%, ")}%`,
    );
    evening.forEach((value, index) =>
      expect(value).toBeGreaterThan(night[index]),
    );
    await expect(row(observer, "Gulshan Avenue")).toContainText(
      "Insufficient history",
    );
    await shot(observer, "map-next-60-minutes");
  });

  await test.step("a prediction outage leaves the other layers working", async () => {
    compose(["stop", "ml-service"]);
    try {
      await observer.getByRole("button", { name: "From now" }).click();
      await expect(observer.locator(".road-next-hour")).toContainText(
        "Road prediction service is not reachable",
        { timeout: 60_000 },
      );
      expect(
        (
          await request.get(`${API_URL}/map/predictions?mode=forecast`)
        ).status(),
      ).toBe(503);
      await layer(observer, "Complaint counts");
      await expect(row(observer)).toContainText("Reports: 1");
      await layer(observer, "Traffic & water");
      await observer
        .locator(".road-status-panel")
        .getByRole("button", { name: "Waterlogging", exact: true })
        .click();
      await expect(row(observer).locator(".road-status-badge")).toHaveText(
        "Reported",
      );
    } finally {
      compose(["start", "ml-service"]);
      compose(["up", "--detach", "--no-recreate", "--wait", "ml-service"]);
    }
  });

  expect(errors, "No application page errors").toEqual([]);
  await context.close();
});
