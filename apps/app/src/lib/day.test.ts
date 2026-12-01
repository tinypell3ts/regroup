import { describe, expect, test } from "bun:test";
import { formatDay, formatRowDay, formatShortDay, fromPickerDate, toPickerDate } from "./day";

describe("formatDay", () => {
  test.each([
    ["2027-03-15", "2027-01-01", "Mon 15 Mar"],
    ["2028-03-15", "2027-01-01", "Wed 15 Mar 2028"],
    ["2026-12-31", "2027-01-01", "Thu 31 Dec 2026"],
    ["2027-01-01", "2027-06-30", "Fri 1 Jan"],
  ])("%s, today %s → %s", (date, today, expected) => expect(formatDay(date, today)).toBe(expected));
});

describe("formatShortDay", () => {
  test.each([
    ["2027-03-15", "2027-01-01", "15 Mar"],
    ["2028-03-15", "2027-01-01", "15 Mar 2028"],
  ])("%s, today %s → %s", (date, today, expected) => expect(formatShortDay(date, today)).toBe(expected));
});

describe("formatRowDay", () => {
  // 2027-03-15 is a Monday.
  test.each([
    ["2027-03-15", "Today"],
    ["2027-03-16", "Tomorrow"],
    ["2027-03-14", "Yesterday"],
    ["2027-03-17", "Wed"],
    ["2027-03-21", "Sun"],
    ["2027-03-22", "22 Mar"],
    ["2027-03-10", "10 Mar"],
    ["2028-01-04", "4 Jan 2028"],
  ])("%s, on Monday 15 March 2027 → %s", (date, expected) => expect(formatRowDay(date, "2027-03-15")).toBe(expected));

  test("lower case in the middle of a sentence", () => {
    expect(formatRowDay("2027-03-16", "2027-03-15", { midSentence: true })).toBe("tomorrow");
    expect(formatRowDay("2027-03-17", "2027-03-15", { midSentence: true })).toBe("Wed");
  });
});

describe("picker dates", () => {
  test.each(["2027-03-15", "2027-03-28", "2027-10-31", "2028-02-29", "2027-12-31"])("%s goes there and back unchanged", (date) => {
    expect(fromPickerDate(toPickerDate(date))).toBe(date);
  });
});
