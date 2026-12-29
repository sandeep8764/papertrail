import { STALE_STAGE_WORKING_DAYS } from "./config";
import type { OrderDerived, OrderStage, RawOrderRecord } from "./domain";

export interface PriorityFactor {
  label: string;
  points: number;
}

export interface PriorityResult {
  score: number;
  reasons: string[];
  factors: PriorityFactor[];
  rank: number | null;
  inFocusQueue: boolean;
}

export type OrderWithDerived = RawOrderRecord & {
  derived: OrderDerived;
  priority: PriorityResult;
};

/**
 * Deterministic, explainable ranking for Part 2 ("I have 40 open orders and time for 10"):
 * Ranks open (non-delivered) orders by urgency × actionability so the ops lead clears
 * high-impact blockers and quick wins instead of staring at externally stalled or held orders.
 */
export function scoreOrder(
  order: Pick<RawOrderRecord, "stage" | "neededBy">,
  derived: OrderDerived
): Omit<PriorityResult, "rank" | "inFocusQueue"> {
  if (order.stage === "DELIVERED") {
    return { score: -1, reasons: ["Delivered"], factors: [] };
  }

  const stage = order.stage as OrderStage;
  const factors: PriorityFactor[] = [];
  const reasons: string[] = [];

  // 1. SLA urgency
  if (derived.workingDaysUntilDue < 0) {
    const overdueDays = Math.abs(derived.workingDaysUntilDue);
    const points = 60 + Math.min(overdueDays * 8, 40);
    factors.push({
      label: `Overdue by ${overdueDays} working day${overdueDays === 1 ? "" : "s"}`,
      points,
    });
    reasons.push(`Late (${overdueDays} wd)`);
  } else if (derived.workingDaysUntilDue === 0) {
    factors.push({ label: "Due today (SLA)", points: 50 });
    reasons.push("Due today");
  } else if (derived.workingDaysUntilDue === 1) {
    factors.push({ label: "Due in 1 working day", points: 36 });
    reasons.push("Due tomorrow");
  } else if (derived.workingDaysUntilDue === 2) {
    factors.push({ label: "Due in 2 working days", points: 26 });
    reasons.push("Due in 2 wd");
  } else if (derived.workingDaysUntilDue <= 5) {
    factors.push({
      label: `Due in ${derived.workingDaysUntilDue} working days`,
      points: 10,
    });
  }

  // 2. Customer neededBy pressure
  if (derived.flags.neededByBeforeSla && order.neededBy) {
    factors.push({
      label: "Customer deadline earlier than standard SLA — expedite or update expectations",
      points: 15,
    });
    reasons.push("Needed before SLA");
  }
  if (derived.workingDaysUntilNeededBy !== null) {
    if (derived.workingDaysUntilNeededBy <= 0) {
      factors.push({ label: "Customer deadline reached or passed", points: 20 });
      reasons.push("Customer deadline now");
    } else if (derived.workingDaysUntilNeededBy <= 2) {
      factors.push({
        label: `Customer needs document in ${derived.workingDaysUntilNeededBy} working day${derived.workingDaysUntilNeededBy === 1 ? "" : "s"}`,
        points: 12,
      });
      if (!derived.flags.neededByBeforeSla) {
        reasons.push("Needed soon");
      }
    }
  }

  // 3. Stage actionability (what ops can actually move right now at 9 am)
  if (stage === "ISSUED") {
    factors.push({ label: "Ready to dispatch (quick win to close)", points: 18 });
    reasons.push("Ready to deliver");
  } else if (stage === "RECEIVED" || stage === "DOCS_CHECKED") {
    factors.push({ label: "Actionable internally right now", points: 12 });
    reasons.push("Actionable now");
  } else if (stage === "SUBMITTED") {
    factors.push({
      label: "Awaiting external authority (chase only if overdue)",
      points: -5,
    });
    reasons.push("Waiting externally");
  } else if (stage === "ON_HOLD") {
    if (derived.flags.missingHoldReason) {
      factors.push({
        label: "On hold with no recorded reason — triage immediately",
        points: 10,
      });
      reasons.push("Missing hold reason");
    } else {
      factors.push({
        label: "On hold awaiting external/customer response",
        points: -15,
      });
      reasons.push("Waiting on hold");
    }
  }

  // 4. Stale / anomaly checks
  if (derived.workingDaysInStage >= STALE_STAGE_WORKING_DAYS) {
    factors.push({
      label: `In current stage for ${derived.workingDaysInStage} working days`,
      points: 6,
    });
    reasons.push(`Stale (${derived.workingDaysInStage} wd)`);
  }

  if (derived.flags.possibleDuplicateOf.length > 0) {
    factors.push({
      label: `Possible duplicate with ${derived.flags.possibleDuplicateOf.join(", ")} — confirm before processing`,
      points: 8,
    });
    reasons.push("Check duplicate");
  }

  const score = factors.reduce((sum, f) => sum + f.points, 0);
  return {
    score,
    reasons: reasons.slice(0, 3),
    factors,
  };
}

function effectiveDeadline(order: RawOrderRecord, derived: OrderDerived): string {
  if (order.neededBy && order.neededBy < derived.dueDate) {
    return order.neededBy;
  }
  return derived.dueDate;
}

export function rankOpenOrders(
  items: Array<{ order: RawOrderRecord; derived: OrderDerived }>,
  focusLimit = 10
): Map<string, PriorityResult> {
  const results = new Map<string, PriorityResult>();
  const openItems = items
    .filter(({ order }) => order.stage !== "DELIVERED")
    .map(({ order, derived }) => ({
      order,
      derived,
      scored: scoreOrder(order, derived),
    }));

  openItems.sort((a, b) => {
    if (b.scored.score !== a.scored.score) {
      return b.scored.score - a.scored.score;
    }
    const deadlineA = effectiveDeadline(a.order, a.derived);
    const deadlineB = effectiveDeadline(b.order, b.derived);
    if (deadlineA !== deadlineB) {
      return deadlineA.localeCompare(deadlineB);
    }
    if (a.order.receivedOn !== b.order.receivedOn) {
      return a.order.receivedOn.localeCompare(b.order.receivedOn);
    }
    return a.order.reference.localeCompare(b.order.reference);
  });

  openItems.forEach((item, index) => {
    const rank = index + 1;
    results.set(item.order.reference, {
      ...item.scored,
      rank,
      inFocusQueue: rank <= focusLimit,
    });
  });

  for (const { order } of items) {
    if (order.stage === "DELIVERED") {
      results.set(order.reference, {
        score: -1,
        reasons: ["Delivered"],
        factors: [],
        rank: null,
        inFocusQueue: false,
      });
    }
  }

  return results;
}
