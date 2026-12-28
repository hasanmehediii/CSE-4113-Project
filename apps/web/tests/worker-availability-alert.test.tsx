import assert from "node:assert/strict";
import { test } from "node:test";
import { civicText } from "../src/lib/civic-i18n";

test("worker coverage alert copy translates cleanly between English and Bangla", () => {
  assert.equal(
    civicText("Worker coverage watch", "en"),
    "Worker coverage watch",
  );
  assert.ok(civicText("Worker coverage watch", "bn").includes("কর্মী"));
  assert.ok(
    civicText("Zero worker coverage during high demand", "bn").includes(
      "উচ্চ চাহিদার",
    ),
  );
  assert.ok(
    civicText("No coverage alert right now", "bn").includes("সতর্কতা নেই"),
  );
  assert.ok(
    civicText("Outside Dhaka monitoring hours (06:00–20:00).", "bn").includes(
      "০৬:০০",
    ),
  );
});
