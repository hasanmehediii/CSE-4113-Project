import assert from "node:assert/strict";
import { test } from "node:test";
import type { Road } from "../src/lib/civic";
import {
  filterRoads,
  matchesRoadSearch,
  normalizeRoadQuery,
} from "../src/lib/road-search";

const roads: (Road & { name_bn?: string })[] = [
  {
    id: "dhanmondi-12",
    name: "Dhanmondi Road 12",
    name_bn: "ধানমন্ডি ১২ নম্বর সড়ক",
    area_id: "dhanmondi",
    latitude: 23.75,
    longitude: 90.38,
    condition: "bad",
    open_complaints: 2,
    sensitivity: "high",
    historical_reports_90d: 4,
    last_report_at: null,
  },
  {
    id: "mirpur-10",
    name: "Mirpur Road",
    area_id: "mirpur",
    latitude: 23.81,
    longitude: 90.37,
    condition: "good",
    open_complaints: 0,
    sensitivity: "medium",
    historical_reports_90d: 1,
    last_report_at: null,
  },
];

test("normalizeRoadQuery trims whitespace and lowercases text", () => {
  assert.equal(normalizeRoadQuery("  MiRpUr  "), "mirpur");
  assert.equal(normalizeRoadQuery("   "), "");
});

test("matchesRoadSearch matches English names case-insensitively and preserves empty queries", () => {
  assert.equal(matchesRoadSearch(roads[0], ""), true);
  assert.equal(matchesRoadSearch(roads[0], "   "), true);
  assert.equal(matchesRoadSearch(roads[0], "dhanmondi"), true);
  assert.equal(matchesRoadSearch(roads[0], "DHANMONDI ROAD"), true);
  assert.equal(matchesRoadSearch(roads[0], "gulshan"), false);
});

test("matchesRoadSearch matches Bangla names when provided directly or via translator", () => {
  assert.equal(matchesRoadSearch(roads[0], "ধানমন্ডি"), true);
  assert.equal(matchesRoadSearch(roads[1], "মিরপুর"), false);
  const translate = (text: string) =>
    text === "Mirpur Road" ? "মিরপুর রোড" : text;
  assert.equal(matchesRoadSearch(roads[1], "মিরপুর", translate), true);
  assert.deepEqual(
    filterRoads(roads, "মিরপুর", translate).map((road) => road.id),
    ["mirpur-10"],
  );
});

test("filterRoads returns the original list when query is empty", () => {
  assert.equal(filterRoads(roads, "   "), roads);
  assert.deepEqual(
    filterRoads(roads, "road 12").map((road) => road.id),
    ["dhanmondi-12"],
  );
});
