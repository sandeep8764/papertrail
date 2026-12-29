import { describe, expect, it } from "vitest";
import {
  buildDuplicateMap,
  classifyRisk,
  deriveOrderFields,
  normalizeEmail,
  toCustomerOrderView,
  validateAdvance,
  validateHold,
  validateRelease,
  type RawOrderRecord,
} from "../src/lib/domain";

const TODAY = "2027-01-11";

function makeOrder(overrides: Partial<RawOrderRecord> = {}): RawOrderRecord {
  const email = overrides.email ?? "test@example.com";
  return {
    reference: "PT-9000",
    customerName: "Test User",
    email,
    normalizedEmail: normalizeEmail(email),
    service: "POLICE_CERT",
    receivedOn: "2027-01-04",
    stage: "RECEIVED",
    stageSince: "2027-01-04",
    neededBy: null,
    heldFrom: null,
    holdReason: null,
    ...overrides,
  };
}

describe("order transition rules", () => {
  it("moves forward exactly one stage at a time", () => {
    expect(validateAdvance("RECEIVED")).toEqual({ ok: true, nextStage: "DOCS_CHECKED" });
    expect(validateAdvance("DOCS_CHECKED")).toEqual({ ok: true, nextStage: "SUBMITTED" });
    expect(validateAdvance("SUBMITTED")).toEqual({ ok: true, nextStage: "ISSUED" });
    expect(validateAdvance("ISSUED")).toEqual({ ok: true, nextStage: "DELIVERED" });
  });

  it("rejects skipping stages, advancing DELIVERED, or advancing while ON_HOLD", () => {
    const skip = validateAdvance("RECEIVED", "SUBMITTED");
    expect(skip.ok).toBe(false);
    if (!skip.ok) expect(skip.code).toBe("INVALID_STAGE_TRANSITION");

    const delivered = validateAdvance("DELIVERED");
    expect(delivered.ok).toBe(false);
    if (!delivered.ok) expect(delivered.code).toBe("ALREADY_DELIVERED");

    const onHold = validateAdvance("ON_HOLD");
    expect(onHold.ok).toBe(false);
    if (!onHold.ok) expect(onHold.code).toBe("ORDER_ON_HOLD");
  });

  it("requires a non-empty reason to hold and forbids holding DELIVERED or ON_HOLD", () => {
    expect(validateHold("RECEIVED", "   ")).toMatchObject({
      ok: false,
      code: "HOLD_REASON_REQUIRED",
    });
    expect(validateHold("DELIVERED", "Customer asked")).toMatchObject({
      ok: false,
      code: "CANNOT_HOLD_DELIVERED",
    });
    expect(validateHold("ON_HOLD", "Another reason")).toMatchObject({
      ok: false,
      code: "ALREADY_ON_HOLD",
    });
    expect(validateHold("DOCS_CHECKED", "  Waiting for ID scan  ")).toEqual({
      ok: true,
      reason: "Waiting for ID scan",
    });
  });

  it("releases ON_HOLD back to heldFrom and rejects invalid releases", () => {
    expect(validateRelease("ON_HOLD", "DOCS_CHECKED")).toEqual({
      ok: true,
      targetStage: "DOCS_CHECKED",
    });
    expect(validateRelease("SUBMITTED", null)).toMatchObject({
      ok: false,
      code: "NOT_ON_HOLD",
    });
    expect(validateRelease("ON_HOLD", null)).toMatchObject({
      ok: false,
      code: "MISSING_HELD_FROM",
    });
    expect(validateRelease("ON_HOLD", "DELIVERED")).toMatchObject({
      ok: false,
      code: "MISSING_HELD_FROM",
    });
  });
});

describe("SLA risk classification and messy data flags", () => {
  it("classifies late, at-risk (0..2 wd), on-track, and never marks DELIVERED late", () => {
    expect(classifyRisk("SUBMITTED", -1)).toBe("LATE");
    expect(classifyRisk("DOCS_CHECKED", 0)).toBe("AT_RISK");
    expect(classifyRisk("RECEIVED", 1)).toBe("AT_RISK");
    expect(classifyRisk("RECEIVED", 2)).toBe("AT_RISK");
    expect(classifyRisk("RECEIVED", 3)).toBe("ON_TRACK");
    expect(classifyRisk("DELIVERED", -10)).toBe("DELIVERED");
  });

  it("normalizes mixed-case emails with trailing spaces (PT-1003)", () => {
    expect(normalizeEmail("Mei.Tanaka@Example.com ")).toBe("mei.tanaka@example.com");
  });

  it("flags duplicate orders without dropping them (PT-1007 & PT-1008)", () => {
    const a = makeOrder({
      reference: "PT-1007",
      email: "priya.nair@example.com",
      service: "FINGERPRINT",
      receivedOn: "2027-01-08",
    });
    const b = makeOrder({
      reference: "PT-1008",
      email: "PRIYA.NAIR@example.com ",
      service: "FINGERPRINT",
      receivedOn: "2027-01-08",
    });
    const map = buildDuplicateMap([a, b]);
    expect(map.get("PT-1007")).toEqual(["PT-1008"]);
    expect(map.get("PT-1008")).toEqual(["PT-1007"]);
  });

  it("flags legacy ON_HOLD orders missing a reason (PT-1009) and infeasible neededBy (PT-1011)", () => {
    const pt1009 = makeOrder({
      reference: "PT-1009",
      service: "POLICE_CERT",
      receivedOn: "2026-12-23",
      stage: "ON_HOLD",
      stageSince: "2026-12-29",
      heldFrom: "DOCS_CHECKED",
      holdReason: null,
    });
    const derived1009 = deriveOrderFields(pt1009, TODAY, []);
    expect(derived1009.riskStatus).toBe("LATE");
    expect(derived1009.flags.missingHoldReason).toBe(true);

    const pt1011 = makeOrder({
      reference: "PT-1011",
      service: "POLICE_CERT",
      receivedOn: "2027-01-08",
      stage: "RECEIVED",
      stageSince: "2027-01-08",
      neededBy: "2027-01-14",
    });
    const derived1011 = deriveOrderFields(pt1011, TODAY, []);
    expect(derived1011.dueDate).toBe("2027-01-22");
    expect(derived1011.flags.neededByBeforeSla).toBe(true);
    expect(derived1011.flags.neededByGapWorkingDays).toBe(6);
  });
});

describe("customer-facing privacy projection", () => {
  it("hides internal fields and renders friendly stage progress", () => {
    const order = makeOrder({
      reference: "PT-1004",
      customerName: "Lucas Pereira",
      service: "POLICE_CERT",
      receivedOn: "2027-01-04",
      stage: "ON_HOLD",
      stageSince: "2027-01-06",
      heldFrom: "RECEIVED",
      holdReason: "Passport scan unreadable",
    });
    const view = toCustomerOrderView(order, TODAY);
    const serialized = JSON.stringify(view);

    expect(view.serviceLabel).toBe("Police certificate");
    expect(view.isOnHold).toBe(true);
    expect(view.progressSteps[0].state).toBe("paused");
    expect(serialized).not.toContain("normalizedEmail");
    expect(serialized).not.toContain("POLICE_CERT");
    expect(serialized).not.toContain("AT_RISK");
    expect(serialized).not.toContain("possibleDuplicateOf");
    expect(serialized).not.toContain("score");
  });
});
