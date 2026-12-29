import { DEFAULT_FOCUS_LIMIT, getToday } from "./config";
import {
  buildDuplicateMap,
  deriveOrderFields,
  isOrderStage,
  normalizeEmail,
  normalizeReference,
  toCustomerOrderView,
  validateAdvance,
  validateHold,
  validateRelease,
  type CustomerOrderView,
  type OrderStage,
  type RiskStatus,
} from "./domain";
import { prisma } from "./prisma";
import { rankOpenOrders, type OrderWithDerived } from "./priority";

export class OrderServiceError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = "OrderServiceError";
  }
}

export interface ListOrdersOptions {
  stage?: string | null;
  risk?: string | null;
  focusOnly?: boolean;
  focusLimit?: number;
  search?: string | null;
}

export interface OrderSummaryMetrics {
  today: string;
  total: number;
  openCount: number;
  lateCount: number;
  atRiskCount: number;
  onHoldCount: number;
  deliveredCount: number;
  alertCount: number;
  focusLimit: number;
}

export interface OrdersListResponse {
  today: string;
  metrics: OrderSummaryMetrics;
  orders: OrderWithDerived[];
}

export interface OrderDetailResponse {
  today: string;
  order: OrderWithDerived;
  history: Array<{
    id: string;
    action: string;
    fromStage: string | null;
    toStage: string | null;
    reason: string | null;
    note: string | null;
    actor: string;
    changedAt: string;
  }>;
}

function enrichOrders(
  rows: Awaited<ReturnType<typeof prisma.order.findMany>>,
  today: string,
  focusLimit: number
): OrderWithDerived[] {
  const dupMap = buildDuplicateMap(rows);
  const items = rows.map((row) => ({
    order: row,
    derived: deriveOrderFields(row, today, dupMap.get(row.reference) ?? []),
  }));
  const rankings = rankOpenOrders(items, focusLimit);

  return items.map(({ order, derived }) => ({
    reference: order.reference,
    customerName: order.customerName,
    email: order.email,
    normalizedEmail: order.normalizedEmail,
    service: order.service,
    receivedOn: order.receivedOn,
    stage: order.stage,
    stageSince: order.stageSince,
    neededBy: order.neededBy,
    heldFrom: order.heldFrom,
    holdReason: order.holdReason,
    updatedAt: order.updatedAt,
    derived,
    priority: rankings.get(order.reference)!,
  }));
}

export async function listOrders(
  options: ListOrdersOptions = {}
): Promise<OrdersListResponse> {
  const today = getToday();
  const focusLimit =
    options.focusLimit && options.focusLimit > 0
      ? Math.min(options.focusLimit, 50)
      : DEFAULT_FOCUS_LIMIT;

  const rows = await prisma.order.findMany({
    orderBy: [{ receivedOn: "asc" }, { reference: "asc" }],
  });

  const allEnriched = enrichOrders(rows, today, focusLimit);

  const metrics: OrderSummaryMetrics = {
    today,
    total: allEnriched.length,
    openCount: allEnriched.filter((o) => o.stage !== "DELIVERED").length,
    lateCount: allEnriched.filter((o) => o.derived.riskStatus === "LATE").length,
    atRiskCount: allEnriched.filter((o) => o.derived.riskStatus === "AT_RISK").length,
    onHoldCount: allEnriched.filter((o) => o.stage === "ON_HOLD").length,
    deliveredCount: allEnriched.filter((o) => o.stage === "DELIVERED").length,
    alertCount: allEnriched.filter(
      (o) =>
        o.derived.flags.missingHoldReason ||
        o.derived.flags.possibleDuplicateOf.length > 0 ||
        o.derived.flags.neededByBeforeSla
    ).length,
    focusLimit,
  };

  let filtered = allEnriched;

  if (options.stage && options.stage !== "ALL") {
    const stageFilter = options.stage.toUpperCase();
    if (!isOrderStage(stageFilter)) {
      throw new OrderServiceError(400, "INVALID_STAGE", `Unknown stage filter "${options.stage}".`);
    }
    filtered = filtered.filter((o) => o.stage === stageFilter);
  }

  if (options.risk && options.risk !== "ALL") {
    const riskFilter = options.risk.toUpperCase();
    if (riskFilter === "LATE_OR_AT_RISK") {
      filtered = filtered.filter(
        (o) => o.derived.riskStatus === "LATE" || o.derived.riskStatus === "AT_RISK"
      );
    } else if (
      riskFilter === "LATE" ||
      riskFilter === "AT_RISK" ||
      riskFilter === "ON_TRACK" ||
      riskFilter === "DELIVERED"
    ) {
      filtered = filtered.filter((o) => o.derived.riskStatus === (riskFilter as RiskStatus));
    } else {
      throw new OrderServiceError(400, "INVALID_RISK", `Unknown risk filter "${options.risk}".`);
    }
  }

  if (options.focusOnly) {
    filtered = filtered.filter((o) => o.priority.inFocusQueue);
  }

  if (options.search && options.search.trim()) {
    const query = options.search.trim().toLowerCase();
    filtered = filtered.filter(
      (o) =>
        o.reference.toLowerCase().includes(query) ||
        o.customerName.toLowerCase().includes(query) ||
        o.normalizedEmail.includes(query)
    );
  }

  // Sort open orders by Focus Queue rank, delivered orders at the end
  filtered.sort((a, b) => {
    const rankA = a.priority.rank ?? Number.MAX_SAFE_INTEGER;
    const rankB = b.priority.rank ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) return rankA - rankB;
    return a.reference.localeCompare(b.reference);
  });

  return { today, metrics, orders: filtered };
}

export async function getOrderDetail(reference: string): Promise<OrderDetailResponse> {
  const today = getToday();
  const normalizedRef = normalizeReference(reference);
  const allRows = await prisma.order.findMany();
  const targetRow = allRows.find((r) => r.reference === normalizedRef);

  if (!targetRow) {
    throw new OrderServiceError(404, "ORDER_NOT_FOUND", `Order "${normalizedRef}" was not found.`);
  }

  const enriched = enrichOrders(allRows, today, DEFAULT_FOCUS_LIMIT);
  const order = enriched.find((o) => o.reference === normalizedRef)!;

  const historyRows = await prisma.orderHistory.findMany({
    where: { orderId: targetRow.id },
    orderBy: { changedAt: "desc" },
  });

  return {
    today,
    order,
    history: historyRows.map((entry) => ({
      id: entry.id,
      action: entry.action,
      fromStage: entry.fromStage,
      toStage: entry.toStage,
      reason: entry.reason,
      note: entry.note,
      actor: entry.actor,
      changedAt: entry.changedAt.toISOString(),
    })),
  };
}

export async function advanceOrder(
  reference: string,
  input: { actor: string; expectedNextStage?: string; note?: string }
): Promise<OrderDetailResponse> {
  const today = getToday();
  const normalizedRef = normalizeReference(reference);

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { reference: normalizedRef } });
    if (!order) {
      throw new OrderServiceError(404, "ORDER_NOT_FOUND", `Order "${normalizedRef}" was not found.`);
    }

    const check = validateAdvance(order.stage as OrderStage, input.expectedNextStage);
    if (!check.ok) {
      throw new OrderServiceError(409, check.code, check.message);
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        stage: check.nextStage,
        stageSince: today,
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: order.id,
        action: "STAGE_ADVANCED",
        fromStage: order.stage,
        toStage: check.nextStage,
        note: input.note?.trim() || null,
        actor: input.actor.trim(),
      },
    });
  });

  return getOrderDetail(normalizedRef);
}

export async function holdOrder(
  reference: string,
  input: { actor: string; reason: string }
): Promise<OrderDetailResponse> {
  const today = getToday();
  const normalizedRef = normalizeReference(reference);

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { reference: normalizedRef } });
    if (!order) {
      throw new OrderServiceError(404, "ORDER_NOT_FOUND", `Order "${normalizedRef}" was not found.`);
    }

    const check = validateHold(order.stage as OrderStage, input.reason);
    if (!check.ok) {
      const status = check.code === "HOLD_REASON_REQUIRED" ? 400 : 409;
      throw new OrderServiceError(status, check.code, check.message);
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        heldFrom: order.stage,
        stage: "ON_HOLD",
        holdReason: check.reason,
        stageSince: today,
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: order.id,
        action: "PUT_ON_HOLD",
        fromStage: order.stage,
        toStage: "ON_HOLD",
        reason: check.reason,
        actor: input.actor.trim(),
      },
    });
  });

  return getOrderDetail(normalizedRef);
}

export async function releaseOrder(
  reference: string,
  input: { actor: string; note?: string }
): Promise<OrderDetailResponse> {
  const today = getToday();
  const normalizedRef = normalizeReference(reference);

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { reference: normalizedRef } });
    if (!order) {
      throw new OrderServiceError(404, "ORDER_NOT_FOUND", `Order "${normalizedRef}" was not found.`);
    }

    const check = validateRelease(order.stage as OrderStage, order.heldFrom);
    if (!check.ok) {
      throw new OrderServiceError(409, check.code, check.message);
    }

    const priorReason = order.holdReason?.trim() || null;

    await tx.order.update({
      where: { id: order.id },
      data: {
        stage: check.targetStage,
        heldFrom: null,
        holdReason: null,
        stageSince: today,
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: order.id,
        action: "RELEASED_FROM_HOLD",
        fromStage: "ON_HOLD",
        toStage: check.targetStage,
        reason: priorReason,
        note:
          input.note?.trim() ||
          (priorReason ? `Previous hold reason: ${priorReason}` : "Released from hold"),
        actor: input.actor.trim(),
      },
    });
  });

  return getOrderDetail(normalizedRef);
}

export async function updateHoldReason(
  reference: string,
  input: { actor: string; reason: string }
): Promise<OrderDetailResponse> {
  const normalizedRef = normalizeReference(reference);
  const trimmedReason = input.reason.trim();

  if (!trimmedReason) {
    throw new OrderServiceError(
      400,
      "HOLD_REASON_REQUIRED",
      "Please enter a non-empty hold reason."
    );
  }

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { reference: normalizedRef } });
    if (!order) {
      throw new OrderServiceError(404, "ORDER_NOT_FOUND", `Order "${normalizedRef}" was not found.`);
    }
    if (order.stage !== "ON_HOLD") {
      throw new OrderServiceError(
        409,
        "NOT_ON_HOLD",
        "Hold reasons can only be updated while an order is on hold."
      );
    }

    await tx.order.update({
      where: { id: order.id },
      data: { holdReason: trimmedReason },
    });

    await tx.orderHistory.create({
      data: {
        orderId: order.id,
        action: "HOLD_REASON_UPDATED",
        fromStage: "ON_HOLD",
        toStage: "ON_HOLD",
        reason: trimmedReason,
        note: order.holdReason
          ? `Replaced previous reason: ${order.holdReason}`
          : "Backfilled missing legacy hold reason",
        actor: input.actor.trim(),
      },
    });
  });

  return getOrderDetail(normalizedRef);
}

export async function lookupCustomerStatus(
  reference: string,
  email: string
): Promise<CustomerOrderView> {
  const today = getToday();
  const normalizedRef = normalizeReference(reference);
  const normalizedMail = normalizeEmail(email);

  const order = await prisma.order.findFirst({
    where: {
      reference: normalizedRef,
      normalizedEmail: normalizedMail,
    },
  });

  if (!order) {
    // Generic message avoids revealing whether the reference exists.
    throw new OrderServiceError(
      404,
      "ORDER_LOOKUP_FAILED",
      "We couldn't find an order matching that reference and email address. Please check both details and try again."
    );
  }

  return toCustomerOrderView(order, today);
}
