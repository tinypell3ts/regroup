import { describe, expect, test } from "bun:test";
import { StoredDate, addDays, daysBetween, isDate, isOverdue, localToday } from "./dates";

describe("isDate", () => {
  test.each([
    ["2027-03-15", true],
    ["2028-02-29", true],
    ["2027-02-29", false],
    ["2027-02-30", false],
    ["2027-13-01", false],
    ["2027-00-10", false],
    ["2027-3-15", false],
    ["2027-03-15T00:00:00Z", false],
    ["", false],
    [null, false],
    [20270315, false],
  ])("%p → %p", (text, expected) => expect(isDate(text)).toBe(expected));
});

describe("addDays", () => {
  test.each([
    ["2027-03-15", 1, "2027-03-16"],
    ["2027-03-31", 1, "2027-04-01"],
    ["2027-12-31", 1, "2028-01-01"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2027-02-28", 1, "2027-03-01"],
    ["2027-03-01", -1, "2027-02-28"],
    ["2027-03-27", 2, "2027-03-29"], // across the clocks going forward in Europe
    ["2027-10-30", 2, "2027-11-01"], // and back
    ["2027-03-15", 0, "2027-03-15"],
  ])("%s %+d → %s", (date, days, expected) => expect(addDays(date, days)).toBe(expected));

  test("refuses something that isn't a date", () => expect(() => addDays("2027-02-30", 1)).toThrow(RangeError));
});

describe("daysBetween", () => {
  test.each([
    ["2027-03-15", "2027-03-15", 0],
    ["2027-03-15", "2027-03-22", 7],
    ["2027-03-22", "2027-03-15", -7],
    ["2027-12-25", "2028-01-01", 7],
    ["2027-03-27", "2027-03-29", 2],
  ])("%s to %s → %d", (from, to, expected) => expect(daysBetween(from, to)).toBe(expected));
});

describe("localToday", () => {
  test("is the device's own calendar day, padded", () => {
    expect(localToday(new Date(2027, 2, 5, 23, 59))).toBe("2027-03-05");
    expect(localToday(new Date(2027, 11, 31, 0, 0))).toBe("2027-12-31");
  });
});

describe("isOverdue", () => {
  const today = "2027-03-15";
  test.each([
    ["due yesterday, not finished", "2027-03-14", false, true],
    ["due yesterday, finished", "2027-03-14", true, false],
    ["due today", "2027-03-15", false, false],
    ["due tomorrow", "2027-03-16", false, false],
    ["no due date", null, false, false],
  ])("%s → %p", (_, due, finished, expected) => expect(isOverdue(due, finished, today)).toBe(expected));
});

describe("StoredDate", () => {
  test.each([
    ["2027-03-15", "2027-03-15"],
    [null, null],
    ["2027-02-30", null],
    ["soon", null],
    [5, null],
  ])("%p → %p", (stored, expected) => expect(StoredDate.parse(stored)).toBe(expected));
});
