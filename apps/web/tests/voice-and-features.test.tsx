import assert from "node:assert/strict";
import { test } from "node:test";
import { validateVoiceTranscript } from "../src/lib/voice-transcript";
import { civicLabel } from "../src/lib/civic-i18n";

test("voice transcript validator accepts Bengali and English sentences and rejects empty or noisy input", () => {
  assert.equal(validateVoiceTranscript("").ok, false);
  assert.equal(validateVoiceTranscript("   ").reason, "empty");
  assert.equal(validateVoiceTranscript("??? !!! ###").ok, false);
  assert.equal(validateVoiceTranscript("হ্যালো").ok, false);

  const bn = validateVoiceTranscript("মিরপুর ১০ নম্বরে ড্রেন বন্ধ হয়ে রাস্তায় পানি জমেছে।");
  assert.equal(bn.ok, true);
  assert.ok(bn.text.includes("মিরপুর"));

  const en = validateVoiceTranscript("Waterlogging near Dhanmondi road 12 since morning.");
  assert.equal(en.ok, true);
});

test("expanded reward ledger reasons have readable English and Bangla labels", () => {
  assert.equal(civicLabel("report_confirmation", "en"), "Report confirmation");
  assert.ok(civicLabel("report_confirmation", "bn").includes("যাচাই"));
  assert.equal(civicLabel("resolution_verification", "en"), "Completion verification");
  assert.ok(civicLabel("resolution_verification", "bn").includes("যাচাই"));
});
