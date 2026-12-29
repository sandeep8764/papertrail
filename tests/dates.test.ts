import { describe, expect, it } from "vitest";
import {
  addWorkingDays,
  isWeekendIso,
  parseIsoDate,
  workingDaysBetween,
} from "../src/lib/dates";

describe("working day calculations", () => {
  it("counts Day 1 as the first working day after a weekday receipt", () => {
    // Thu 2026-12-31 + 7 wd -> Fri 1, Mon 4, Tue 5, Wed 6, Thu 7, Fri 8, Mon 11 Jan
    expect(addWorkingDays("2026-12-31", 7)).toBe("2027-01-11");
    // Tue 2027-01-05 + 3 wd -> Wed 6, Thu 7, Fri 8 Jan
    expect(addWorkingDays("2027-01-05", 3)).toBe("2027-01-08");
  });

  it("handles orders received on a weekend (PT-1006: Saturday 2027-01-02)", () => {
    expect(isWeekendIso("2027-01-02")).toBe(true);
    // First working day after Sat Jan 2 is Mon Jan 4 -> 10 wd lands on Fri 2027-01-15
    expect(addWorkingDays("2027-01-02", 10)).toBe("2027-01-15");
    // Sunday receipt also starts Day 1 on Monday
    expect(addWorkingDays("2027-01-03", 10)).toBe("2027-01-15");
  });

  it("crosses the year boundary accurately (PT-1001 & PT-1009)", () => {
    // Thu 2026-12-24 + 10 wd -> Thu 2027-01-07
    expect(addWorkingDays("2026-12-24", 10)).toBe("2027-01-07");
    // Wed 2026-12-23 + 10 wd -> Wed 2027-01-06
    expect(addWorkingDays("2026-12-23", 10)).toBe("2027-01-06");
  });

  it("computes signed workingDaysBetween without counting weekends", () => {
    expect(workingDaysBetween("2027-01-11", "2027-01-11")).toBe(0);
    expect(workingDaysBetween("2027-01-08", "2027-01-11")).toBe(1); // Fri -> Mon
    expect(workingDaysBetween("2027-01-11", "2027-01-08")).toBe(-1); // Mon -> Fri (1 wd overdue)
    expect(workingDaysBetween("2027-01-11", "2027-01-07")).toBe(-2); // PT-1001
    expect(workingDaysBetween("2027-01-11", "2027-01-06")).toBe(-3); // PT-1009
    expect(workingDaysBetween("2027-01-11", "2027-01-13")).toBe(2); // PT-1007/1008
    expect(workingDaysBetween("2027-01-09", "2027-01-10")).toBe(0); // Sat -> Sun
  });

  it("rejects invalid or overflowing calendar dates", () => {
    expect(() => parseIsoDate("2027-02-30")).toThrow();
    expect(() => parseIsoDate("11-01-2027")).toThrow();
  });
});
