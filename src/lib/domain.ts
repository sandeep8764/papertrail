import { AT_RISK_WINDOW_WORKING_DAYS, SLA_WORKING_DAYS } from "./config";
import {
  addWorkingDays,
  formatCustomerDate,
  isWeekendIso,
  workingDaysBetween,
} from "./dates";

export const SERVICES = ["POLICE_CERT", "APOSTILLE", "FINGERPRINT"] as const;
export type ServiceType = (typeof SERVICES)[number];

export const ACTIVE_STAGES = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;
export type ActiveStage = (typeof ACTIVE_STAGES)[number];

export const ALL_STAGES = [...ACTIVE_STAGES, "ON_HOLD"] as const;
export type OrderStage = (typeof ALL_STAGES)[number];

export type RiskStatus = "LATE" | "AT_RISK" | "ON_TRACK" | "DELIVERED";

export const SERVICE_LABELS: Record<ServiceType, string> = {
  POLICE_CERT: "Police certificate",
  APOSTILLE: "Apostille",
  FINGERPRINT: "Fingerprinting",
};

export const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};

export const CUSTOMER_STAGE_COPY: Record<
  ActiveStage,
  { headline: string; description: string; nextStep: string }
> = {
  RECEIVED: {
    headline: "We've received your order",
    description:
      "Your request is safely in our queue. Next, a specialist will check that all your documents meet the authority's requirements.",
    nextStep: "Document check",
  },
  DOCS_CHECKED: {
    headline: "Your documents have been checked",
    description:
      "Everything looks complete and ready. We're preparing your application to submit to the issuing authority.",
    nextStep: "Submission to issuing authority",
  },
  SUBMITTED: {
    headline: "Your application has been submitted",
    description:
      "We've sent your application to the issuing authority and are waiting for them to process and issue your document.",
    nextStep: "Document issued",
  },
  ISSUED: {
    headline: "Your document has been issued",
    description:
      "Great news — your official document is ready and is being prepared for delivery to you.",
    nextStep: "Delivery",
  },
  DELIVERED: {
    headline: "Delivered",
    description: "Your order has been delivered. Thank you for using PaperTrail.",
    nextStep: "Complete",
  },
};

export interface RawOrderRecord {
  reference: string;
  customerName: string;
  email: string;
  normalizedEmail: string;
  service: string;
  receivedOn: string;
  stage: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
  updatedAt?: Date;
}

export interface DataQualityFlags {
  possibleDuplicateOf: string[];
  missingHoldReason: boolean;
  receivedOnWeekend: boolean;
  neededByBeforeSla: boolean;
  neededByGapWorkingDays: number | null;
}

export interface OrderDerived {
  dueDate: string;
  slaWorkingDays: number;
  workingDaysUntilDue: number;
  workingDaysInStage: number;
  workingDaysUntilNeededBy: number | null;
  riskStatus: RiskStatus;
  nextStage: ActiveStage | null;
  canAdvance: boolean;
  canHold: boolean;
  canRelease: boolean;
  flags: DataQualityFlags;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeReference(reference: string): string {
  return reference.trim().toUpperCase();
}

export function isServiceType(value: string): value is ServiceType {
  return (SERVICES as readonly string[]).includes(value);
}

export function isActiveStage(value: string): value is ActiveStage {
  return (ACTIVE_STAGES as readonly string[]).includes(value);
}

export function isOrderStage(value: string): value is OrderStage {
  return (ALL_STAGES as readonly string[]).includes(value);
}

export function getNextStage(stage: OrderStage): ActiveStage | null {
  if (stage === "ON_HOLD") return null;
  const idx = ACTIVE_STAGES.indexOf(stage);
  if (idx === -1 || idx >= ACTIVE_STAGES.length - 1) return null;
  return ACTIVE_STAGES[idx + 1];
}

export function calculateDueDate(service: ServiceType, receivedOn: string): string {
  return addWorkingDays(receivedOn, SLA_WORKING_DAYS[service]);
}

export function classifyRisk(
  stage: OrderStage,
  workingDaysUntilDue: number,
  atRiskWindow = AT_RISK_WINDOW_WORKING_DAYS
): RiskStatus {
  if (stage === "DELIVERED") return "DELIVERED";
  if (workingDaysUntilDue < 0) return "LATE";
  if (workingDaysUntilDue <= atRiskWindow) return "AT_RISK";
  return "ON_TRACK";
}

/**
 * Rule checks for state transitions (shared between UI affordances and strict API validation).
 */
export function validateAdvance(stage: OrderStage, expectedNextStage?: string): {
  ok: true;
  nextStage: ActiveStage;
} | {
  ok: false;
  code: string;
  message: string;
} {
  if (stage === "ON_HOLD") {
    return {
      ok: false,
      code: "ORDER_ON_HOLD",
      message: "Cannot advance an order while it is on hold. Release the hold first.",
    };
  }
  const nextStage = getNextStage(stage);
  if (!nextStage) {
    return {
      ok: false,
      code: "ALREADY_DELIVERED",
      message: "Delivered orders cannot be moved to another stage.",
    };
  }
  if (expectedNextStage && expectedNextStage !== nextStage) {
    return {
      ok: false,
      code: "INVALID_STAGE_TRANSITION",
      message: `Orders move one stage at a time. From "${STAGE_LABELS[stage]}", the only valid next stage is "${STAGE_LABELS[nextStage]}".`,
    };
  }
  return { ok: true, nextStage };
}

export function validateHold(stage: OrderStage, reason: string): {
  ok: true;
  reason: string;
} | {
  ok: false;
  code: string;
  message: string;
} {
  if (stage === "DELIVERED") {
    return {
      ok: false,
      code: "CANNOT_HOLD_DELIVERED",
      message: "Delivered orders cannot be placed on hold.",
    };
  }
  if (stage === "ON_HOLD") {
    return {
      ok: false,
      code: "ALREADY_ON_HOLD",
      message: "Order is already on hold.",
    };
  }
  const trimmed = reason.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: "HOLD_REASON_REQUIRED",
      message: "A reason is required to place an order on hold.",
    };
  }
  return { ok: true, reason: trimmed };
}

export function validateRelease(
  stage: OrderStage,
  heldFrom: string | null
): {
  ok: true;
  targetStage: ActiveStage;
} | {
  ok: false;
  code: string;
  message: string;
} {
  if (stage !== "ON_HOLD") {
    return {
      ok: false,
      code: "NOT_ON_HOLD",
      message: "Only orders currently on hold can be released.",
    };
  }
  if (!heldFrom || !isActiveStage(heldFrom) || heldFrom === "DELIVERED") {
    return {
      ok: false,
      code: "MISSING_HELD_FROM",
      message: "This order is missing a valid previous stage to return to.",
    };
  }
  return { ok: true, targetStage: heldFrom };
}

/**
 * Flags potential duplicate orders sharing the same normalized customer email,
 * service type, and receipt date. Never deletes records — surfaces them for ops review.
 */
export function buildDuplicateMap(
  orders: Pick<RawOrderRecord, "reference" | "normalizedEmail" | "service" | "receivedOn">[]
): Map<string, string[]> {
  const buckets = new Map<string, string[]>();
  for (const order of orders) {
    const key = `${order.normalizedEmail}|${order.service}|${order.receivedOn}`;
    const existing = buckets.get(key) ?? [];
    existing.push(order.reference);
    buckets.set(key, existing);
  }

  const result = new Map<string, string[]>();
  for (const refs of buckets.values()) {
    if (refs.length < 2) continue;
    for (const ref of refs) {
      result.set(
        ref,
        refs.filter((other) => other !== ref).sort()
      );
    }
  }
  return result;
}

export function deriveOrderFields(
  order: RawOrderRecord,
  today: string,
  duplicateRefs: string[] = []
): OrderDerived {
  if (!isServiceType(order.service)) {
    throw new Error(`Unknown service "${order.service}" on order ${order.reference}`);
  }
  if (!isOrderStage(order.stage)) {
    throw new Error(`Unknown stage "${order.stage}" on order ${order.reference}`);
  }

  const service = order.service;
  const stage = order.stage;
  const slaWorkingDays = SLA_WORKING_DAYS[service];
  const dueDate = calculateDueDate(service, order.receivedOn);
  const workingDaysUntilDue = workingDaysBetween(today, dueDate);
  const workingDaysInStage = Math.max(0, workingDaysBetween(order.stageSince, today));
  const workingDaysUntilNeededBy = order.neededBy
    ? workingDaysBetween(today, order.neededBy)
    : null;

  const riskStatus = classifyRisk(stage, workingDaysUntilDue);
  const nextStage = getNextStage(stage);

  const neededByGapWorkingDays = order.neededBy
    ? workingDaysBetween(order.neededBy, dueDate)
    : null;
  const neededByBeforeSla =
    stage !== "DELIVERED" &&
    neededByGapWorkingDays !== null &&
    neededByGapWorkingDays > 0;

  return {
    dueDate,
    slaWorkingDays,
    workingDaysUntilDue,
    workingDaysInStage,
    workingDaysUntilNeededBy,
    riskStatus,
    nextStage,
    canAdvance: stage !== "ON_HOLD" && stage !== "DELIVERED",
    canHold: stage !== "ON_HOLD" && stage !== "DELIVERED",
    canRelease:
      stage === "ON_HOLD" &&
      order.heldFrom !== null &&
      isActiveStage(order.heldFrom) &&
      order.heldFrom !== "DELIVERED",
    flags: {
      possibleDuplicateOf: duplicateRefs,
      missingHoldReason: stage === "ON_HOLD" && !order.holdReason?.trim(),
      receivedOnWeekend: isWeekendIso(order.receivedOn),
      neededByBeforeSla,
      neededByGapWorkingDays,
    },
  };
}

export interface CustomerOrderView {
  reference: string;
  customerFirstName: string;
  serviceLabel: string;
  statusHeadline: string;
  statusDescription: string;
  nextStepLabel: string;
  isOnHold: boolean;
  isDelivered: boolean;
  isDelayed: boolean;
  holdMessage: string | null;
  receivedDateLabel: string;
  estimatedCompletionLabel: string;
  requestedByLabel: string | null;
  progressSteps: {
    label: string;
    state: "completed" | "current" | "paused" | "upcoming";
  }[];
}

/**
 * Customer-safe projection: explicitly excludes staff names, internal audit history,
 * priority scores, duplicate alerts, internal SLA labels, raw enums, and data-quality flags.
 */
export function toCustomerOrderView(
  order: RawOrderRecord,
  today: string
): CustomerOrderView {
  const derived = deriveOrderFields(order, today, []);
  const service = order.service as ServiceType;
  const stage = order.stage as OrderStage;
  const isOnHold = stage === "ON_HOLD";
  const isDelivered = stage === "DELIVERED";

  const activeAnchor: ActiveStage =
    isOnHold && order.heldFrom && isActiveStage(order.heldFrom)
      ? order.heldFrom
      : isOnHold
        ? "RECEIVED"
        : stage;

  const anchorIndex = ACTIVE_STAGES.indexOf(activeAnchor);
  const copy = CUSTOMER_STAGE_COPY[activeAnchor];
  const firstName = order.customerName.trim().split(/\s+/)[0] || "there";

  const progressSteps = ACTIVE_STAGES.map((step, index) => {
    let state: "completed" | "current" | "paused" | "upcoming";
    if (isDelivered) {
      state = "completed";
    } else if (index < anchorIndex) {
      state = "completed";
    } else if (index === anchorIndex) {
      state = isOnHold ? "paused" : "current";
    } else {
      state = "upcoming";
    }
    return {
      label: STAGE_LABELS[step],
      state,
    };
  });

  const holdMessage = isOnHold
    ? order.holdReason?.trim()
      ? `Your order is currently paused because: ${order.holdReason.trim()}. Once this is resolved, we'll pick up right where we left off (${STAGE_LABELS[activeAnchor]}).`
      : `Your order is temporarily paused while our team reviews a detail. Please reply to your confirmation email or contact support if you need help.`
    : null;

  return {
    reference: order.reference,
    customerFirstName: firstName,
    serviceLabel: SERVICE_LABELS[service],
    statusHeadline: isOnHold ? "Your order is on hold" : copy.headline,
    statusDescription: isOnHold
      ? "We've paused processing for now so nothing gets submitted incorrectly."
      : copy.description,
    nextStepLabel: isOnHold
      ? `Resume at ${STAGE_LABELS[activeAnchor]}`
      : copy.nextStep,
    isOnHold,
    isDelivered,
    isDelayed: !isDelivered && derived.riskStatus === "LATE",
    holdMessage,
    receivedDateLabel: formatCustomerDate(order.receivedOn),
    estimatedCompletionLabel: formatCustomerDate(derived.dueDate),
    requestedByLabel: order.neededBy ? formatCustomerDate(order.neededBy) : null,
    progressSteps,
  };
}
