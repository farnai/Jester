import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseIsoTime,
  formatIsoTime,
  matchTimePeriod,
  TIME_PERIODS,
  HOURS_OPTIONS,
  MINUTES_OPTIONS,
} from "../birthTimeUtils.ts";

describe("Birth Time Utils & Validation Suite", () => {
  it("should have all 5 standard Georgian day periods", () => {
    assert.strictEqual(TIME_PERIODS.length, 5);
    const ids = TIME_PERIODS.map((p) => p.id);
    assert.deepStrictEqual(ids, ["dawn", "morning", "afternoon", "evening", "night"]);
  });

  it("should have exactly 24 hours options and 60 minutes options", () => {
    assert.strictEqual(HOURS_OPTIONS.length, 24);
    assert.strictEqual(MINUTES_OPTIONS.length, 60);
    assert.strictEqual(HOURS_OPTIONS[0].value, "00");
    assert.strictEqual(HOURS_OPTIONS[23].value, "23");
    assert.strictEqual(MINUTES_OPTIONS[0].value, "00");
    assert.strictEqual(MINUTES_OPTIONS[59].value, "59");
  });

  it("should parse valid ISO time strings correctly", () => {
    assert.deepStrictEqual(parseIsoTime("14:30"), { hour: "14", minute: "30" });
    assert.deepStrictEqual(parseIsoTime("09:05:00"), { hour: "09", minute: "05" });
    assert.deepStrictEqual(parseIsoTime("00:00"), { hour: "00", minute: "00" });
    assert.deepStrictEqual(parseIsoTime("23:59"), { hour: "23", minute: "59" });
  });

  it("should return empty hour and minute for empty or invalid strings", () => {
    assert.deepStrictEqual(parseIsoTime(""), { hour: "", minute: "" });
    assert.deepStrictEqual(parseIsoTime(null), { hour: "", minute: "" });
    assert.deepStrictEqual(parseIsoTime(undefined), { hour: "", minute: "" });
    assert.deepStrictEqual(parseIsoTime("invalid"), { hour: "", minute: "" });
    assert.deepStrictEqual(parseIsoTime("25:00"), { hour: "", minute: "" });
    assert.deepStrictEqual(parseIsoTime("12:60"), { hour: "", minute: "" });
  });

  it("should format valid hour and minute to HH:MM", () => {
    assert.strictEqual(formatIsoTime("14", "30"), "14:30");
    assert.strictEqual(formatIsoTime("9", "5"), "09:05");
    assert.strictEqual(formatIsoTime("0", "0"), "00:00");
  });

  it("should return empty string if either hour or minute is missing", () => {
    assert.strictEqual(formatIsoTime("", "30"), "");
    assert.strictEqual(formatIsoTime("14", ""), "");
    assert.strictEqual(formatIsoTime("", ""), "");
  });

  it("should correctly identify day period from time string", () => {
    assert.strictEqual(matchTimePeriod("04:30"), "dawn");
    assert.strictEqual(matchTimePeriod("09:15"), "morning");
    assert.strictEqual(matchTimePeriod("14:00"), "afternoon");
    assert.strictEqual(matchTimePeriod("19:45"), "evening");
    assert.strictEqual(matchTimePeriod("23:10"), "night");
    assert.strictEqual(matchTimePeriod("01:00"), "night");
  });
});
