import { describe, expect, it } from "vitest";
import { buildDuplicateMap, deriveOrderFields, normalizeEmail, type RawOrderRecord } from "../src/lib/domain";
import { rankOpenOrders } from "../src/lib/priority";
import sampleOrders from "../orders.json";

const TODAY = "2027-01-11";

function toRawOrders(): RawOrderRecord[] {
  return sampleOrders.map((row) => ({
    ...row,
    normalizedEmail: normalizeEmail(row.email),
  }));
}

describe("Focus Queue priority ranking (Part 2)", () => {
  it("excludes delivered orders and caps the focus queue at the requested limit", () => {
    const raw = toRawOrders();
    const dupMap = buildDuplicateMap(raw);
    const items = raw.map((order) => ({
      order,
      derived: deriveOrderFields(order, TODAY, dupMap.get(order.reference) ?? []),
    }));

    const rankings = rankOpenOrders(items, 10);
    expect(rankings.get("PT-1005")?.inFocusQueue).toBe(false);
    expect(rankings.get("PT-1005")?.rank).toBeNull();

    const inFocus = Array.from(rankings.values()).filter((r) => r.inFocusQueue);
    expect(inFocus).toHaveLength(10);
  });

  it("ranks actionable late quick-wins (PT-1010 ISSUED) above normal on-hold orders (PT-1004)", () => {
    const raw = toRawOrders();
    const dupMap = buildDuplicateMap(raw);
    const items = raw.map((order) => ({
      order,
      derived: deriveOrderFields(order, TODAY, dupMap.get(order.reference) ?? []),
    }));

    const rankings = rankOpenOrders(items, 10);
    const pt1010 = rankings.get("PT-1010")!;
    const pt1004 = rankings.get("PT-1004")!;
    const pt1009 = rankings.get("PT-1009")!;

    expect(pt1010.rank).toBeLessThan(pt1004.rank!);
    // Legacy missing hold reason on overdue order PT-1009 must surface near the very top
    expect(pt1009.inFocusQueue).toBe(true);
    expect(pt1009.reasons.join(" ")).toContain("Missing hold reason");
    // Normal waiting on-hold PT-1004 is pushed outside the top 10 when 10 other open orders exist
    expect(pt1004.inFocusQueue).toBe(false);
  });
});
