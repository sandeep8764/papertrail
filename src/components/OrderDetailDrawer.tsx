"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  History,
  PauseCircle,
  PlayCircle,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  ACTIVE_STAGES,
  SERVICE_LABELS,
  STAGE_LABELS,
  type ActiveStage,
  type OrderStage,
  type ServiceType,
} from "@/lib/domain";
import { formatShortDate } from "@/lib/dates";
import type { OrderDetailResponse } from "@/lib/orders-service";
import { RiskBadge, StageBadge } from "./StatusBadge";

const ACTOR_STORAGE_KEY = "papertrail_operator_name";

interface OrderDetailDrawerProps {
  reference: string | null;
  onClose: () => void;
  onOrderUpdated: () => void;
}

function formatActionLabel(action: string): string {
  switch (action) {
    case "IMPORTED":
      return "Imported";
    case "STAGE_ADVANCED":
      return "Stage advanced";
    case "PUT_ON_HOLD":
      return "Placed on hold";
    case "RELEASED_FROM_HOLD":
      return "Released from hold";
    case "HOLD_REASON_UPDATED":
      return "Hold reason updated";
    default:
      return action;
  }
}

export function OrderDetailDrawer({
  reference,
  onClose,
  onOrderUpdated,
}: OrderDetailDrawerProps) {
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [actor, setActor] = useState("");
  const [advanceNote, setAdvanceNote] = useState("");
  const [holdReason, setHoldReason] = useState("");
  const [editHoldReason, setEditHoldReason] = useState("");
  const [showHoldForm, setShowHoldForm] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ACTOR_STORAGE_KEY);
      if (saved) setActor(saved);
    } catch {
      // Ignore storage access issues
    }
  }, []);

  useEffect(() => {
    if (!reference) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setActionError(null);
    setActionSuccess(null);
    setShowHoldForm(false);
    setHoldReason("");
    setAdvanceNote("");

    fetch(`/api/orders/${encodeURIComponent(reference)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error?.message ?? "Failed to load order details.");
        }
        return data as OrderDetailResponse;
      })
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          setEditHoldReason(data.order.holdReason ?? "");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load order.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reference]);

  useEffect(() => {
    if (!reference) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reference, onClose]);

  if (!reference) return null;

  function persistActor(value: string) {
    setActor(value);
    try {
      window.localStorage.setItem(ACTOR_STORAGE_KEY, value);
    } catch {
      // Ignore storage access issues
    }
  }

  async function runAction(
    endpoint: string,
    method: "POST" | "PATCH",
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    if (!actor.trim()) {
      setActionError("Please enter your name above before making a change.");
      return;
    }

    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, actor: actor.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Action failed.");
        return;
      }

      setDetail(data as OrderDetailResponse);
      setEditHoldReason(data.order.holdReason ?? "");
      setActionSuccess(successMsg);
      setShowHoldForm(false);
      setHoldReason("");
      setAdvanceNote("");
      onOrderUpdated();
    } catch {
      setActionError("Network error while updating the order.");
    } finally {
      setSubmitting(false);
    }
  }

  const order = detail?.order;
  const activeAnchor: ActiveStage | null = order
    ? order.stage === "ON_HOLD"
      ? ((order.heldFrom as ActiveStage) || "RECEIVED")
      : (order.stage as ActiveStage)
    : null;
  const anchorIndex = activeAnchor ? ACTIVE_STAGES.indexOf(activeAnchor) : -1;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[var(--border)] bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-semibold tracking-tight text-[var(--ink)]">
                {reference}
              </h2>
              {order && (
                <RiskBadge
                  status={order.derived.riskStatus}
                  workingDaysUntilDue={order.derived.workingDaysUntilDue}
                />
              )}
            </div>
            {order && (
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                {order.customerName} ·{" "}
                {SERVICE_LABELS[order.service as ServiceType] ?? order.service}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order details"
            className="rounded-lg p-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {loading && (
            <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
              Loading order details...
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {order && (
            <>
              {/* Data Quality Alerts */}
              {(order.derived.flags.missingHoldReason ||
                order.derived.flags.possibleDuplicateOf.length > 0 ||
                order.derived.flags.neededByBeforeSla ||
                order.derived.flags.receivedOnWeekend) && (
                <div className="space-y-2">
                  {order.derived.flags.missingHoldReason && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <span className="font-semibold">Missing hold reason (legacy data):</span>{" "}
                        This order was imported on hold without a reason. Add one below or release the hold.
                      </div>
                    </div>
                  )}
                  {order.derived.flags.possibleDuplicateOf.length > 0 && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                      <Copy className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <span className="font-semibold">Possible duplicate order:</span>{" "}
                        Shares customer email, service, and receipt date with{" "}
                        <span className="font-semibold">
                          {order.derived.flags.possibleDuplicateOf.join(", ")}
                        </span>
                        . Confirm with the customer before processing both.
                      </div>
                    </div>
                  )}
                  {order.derived.flags.neededByBeforeSla && order.neededBy && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-900">
                      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <span className="font-semibold">Tight customer deadline:</span>{" "}
                        Needed by {formatShortDate(order.neededBy)}, which is{" "}
                        {order.derived.flags.neededByGapWorkingDays} working days before the standard SLA due date ({formatShortDate(order.derived.dueDate)}).
                      </div>
                    </div>
                  )}
                  {order.derived.flags.receivedOnWeekend && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                      Received on a weekend ({formatShortDate(order.receivedOn)}). Day 1 of the SLA clock started on the following Monday.
                    </div>
                  )}
                </div>
              )}

              {/* Key Dates & Stage */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
                <div>
                  <span className="text-[var(--ink-muted)]">Current stage</span>
                  <div className="mt-1">
                    <StageBadge stage={order.stage} heldFrom={order.heldFrom} />
                  </div>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)]">Customer email</span>
                  <div className="mt-1 break-all font-medium text-[var(--ink)]">
                    {order.normalizedEmail}
                  </div>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)]">Received</span>
                  <div className="mt-0.5 font-medium text-[var(--ink)]">
                    {formatShortDate(order.receivedOn)}
                  </div>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)]">
                    SLA due ({order.derived.slaWorkingDays} wd)
                  </span>
                  <div className="mt-0.5 font-medium text-[var(--ink)]">
                    {formatShortDate(order.derived.dueDate)}
                  </div>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)]">In current stage since</span>
                  <div className="mt-0.5 font-medium text-[var(--ink)]">
                    {formatShortDate(order.stageSince)} ({order.derived.workingDaysInStage} wd)
                  </div>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)]">Customer needed by</span>
                  <div className="mt-0.5 font-medium text-[var(--ink)]">
                    {order.neededBy ? formatShortDate(order.neededBy) : "Not specified"}
                  </div>
                </div>
              </div>

              {/* Progress Stepper */}
              <div>
                <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  Workflow progress
                </h3>
                <div className="grid grid-cols-5 gap-1.5">
                  {ACTIVE_STAGES.map((step, idx) => {
                    const isCompleted =
                      order.stage === "DELIVERED" || idx < anchorIndex;
                    const isCurrent =
                      order.stage !== "DELIVERED" &&
                      order.stage !== "ON_HOLD" &&
                      idx === anchorIndex;
                    const isPaused = order.stage === "ON_HOLD" && idx === anchorIndex;

                    return (
                      <div key={step} className="flex flex-col items-center text-center">
                        <div
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                            isCompleted
                              ? "bg-emerald-600 text-white"
                              : isPaused
                                ? "bg-purple-600 text-white"
                                : isCurrent
                                  ? "bg-[var(--accent)] text-white"
                                  : "bg-[var(--surface-muted)] text-[var(--ink-muted)]"
                          }`}
                        >
                          {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                        </div>
                        <span className="mt-1.5 text-[10px] leading-tight text-[var(--ink-muted)]">
                          {STAGE_LABELS[step]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Actions Panel */}
              <div className="rounded-xl border border-[var(--border)] bg-white p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--ink)]">
                    Update order
                  </h3>
                  {order.priority.rank !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)]">
                      <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                      Queue #{order.priority.rank}
                    </span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="operator-name"
                    className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]"
                  >
                    <User className="h-3.5 w-3.5" />
                    Your name (recorded in history)
                  </label>
                  <input
                    id="operator-name"
                    type="text"
                    value={actor}
                    onChange={(e) => persistActor(e.target.value)}
                    placeholder="e.g. Jordan Patel"
                    className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
                  />
                </div>

                {actionError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {actionError}
                  </div>
                )}
                {actionSuccess && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                    {actionSuccess}
                  </div>
                )}

                {order.stage === "DELIVERED" ? (
                  <div className="rounded-lg bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800">
                    This order has been delivered. No further stage changes or holds are allowed.
                  </div>
                ) : order.stage === "ON_HOLD" ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-purple-200 bg-purple-50 px-3.5 py-3 text-xs text-purple-900">
                      <span className="font-semibold">Currently on hold</span>{" "}
                      (left{" "}
                      <span className="font-semibold">
                        {order.heldFrom
                          ? STAGE_LABELS[order.heldFrom as OrderStage]
                          : "unknown stage"}
                      </span>
                      ).
                      {order.holdReason ? (
                        <p className="mt-1">Reason: {order.holdReason}</p>
                      ) : (
                        <p className="mt-1 font-medium text-rose-700">
                          No hold reason recorded yet.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={submitting || !order.derived.canRelease}
                      onClick={() =>
                        runAction(
                          `/api/orders/${encodeURIComponent(order.reference)}/release`,
                          "POST",
                          {},
                          `Released hold and returned to ${STAGE_LABELS[order.heldFrom as OrderStage]}.`
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      <PlayCircle className="h-4 w-4" />
                      Release hold →{" "}
                      {order.heldFrom
                        ? STAGE_LABELS[order.heldFrom as OrderStage]
                        : "previous stage"}
                    </button>

                    <div className="border-t border-[var(--border)] pt-3">
                      <label
                        htmlFor="edit-hold-reason"
                        className="mb-1 block text-xs font-medium text-[var(--ink-muted)]"
                      >
                        {order.holdReason ? "Update hold reason" : "Add missing hold reason"}
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="edit-hold-reason"
                          type="text"
                          value={editHoldReason}
                          onChange={(e) => setEditHoldReason(e.target.value)}
                          placeholder="e.g. Awaiting notarized copy from customer"
                          className="flex-1 rounded-lg border border-[var(--border)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                        />
                        <button
                          type="button"
                          disabled={submitting || !editHoldReason.trim()}
                          onClick={() =>
                            runAction(
                              `/api/orders/${encodeURIComponent(order.reference)}/hold-reason`,
                              "PATCH",
                              { reason: editHoldReason },
                              "Hold reason saved."
                            )
                          }
                          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-muted)] disabled:opacity-50"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="advance-note"
                        className="mb-1 block text-xs font-medium text-[var(--ink-muted)]"
                      >
                        Optional note for this move
                      </label>
                      <input
                        id="advance-note"
                        type="text"
                        value={advanceNote}
                        onChange={(e) => setAdvanceNote(e.target.value)}
                        placeholder="e.g. Verified passport and address proof"
                        className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {order.derived.nextStage && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            runAction(
                              `/api/orders/${encodeURIComponent(order.reference)}/advance`,
                              "POST",
                              {
                                expectedNextStage: order.derived.nextStage,
                                note: advanceNote || undefined,
                              },
                              `Moved to ${STAGE_LABELS[order.derived.nextStage!]}.`
                            )
                          }
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
                        >
                          Move to {STAGE_LABELS[order.derived.nextStage]}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setShowHoldForm((v) => !v)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3.5 py-2.5 text-sm font-medium text-purple-800 transition hover:bg-purple-100 disabled:opacity-50"
                      >
                        <PauseCircle className="h-4 w-4" />
                        Put on hold
                      </button>
                    </div>

                    {showHoldForm && (
                      <div className="space-y-2.5 rounded-lg border border-purple-200 bg-purple-50/60 p-3">
                        <label
                          htmlFor="hold-reason-input"
                          className="block text-xs font-medium text-purple-900"
                        >
                          Hold reason (required)
                        </label>
                        <textarea
                          id="hold-reason-input"
                          rows={2}
                          value={holdReason}
                          onChange={(e) => setHoldReason(e.target.value)}
                          placeholder="Why is this order being paused?"
                          className="w-full rounded-lg border border-purple-200 bg-white px-3 py-2 text-sm outline-none focus:border-purple-500"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowHoldForm(false)}
                            className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:bg-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              runAction(
                                `/api/orders/${encodeURIComponent(order.reference)}/hold`,
                                "POST",
                                { reason: holdReason },
                                "Order placed on hold."
                              )
                            }
                            className="rounded-lg bg-purple-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-purple-800 disabled:opacity-50"
                          >
                            Confirm hold
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Priority Breakdown */}
              {order.priority.factors.length > 0 && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                      Focus queue score breakdown
                    </h3>
                    <span className="text-xs font-semibold text-[var(--accent)]">
                      {order.priority.score} pts
                      {order.priority.rank ? ` (Rank #${order.priority.rank})` : ""}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {order.priority.factors.map((factor, i) => (
                      <li key={i} className="flex items-start justify-between gap-3">
                        <span className="text-[var(--ink)]">{factor.label}</span>
                        <span
                          className={`shrink-0 font-mono font-medium ${
                            factor.points >= 0 ? "text-emerald-700" : "text-slate-500"
                          }`}
                        >
                          {factor.points >= 0 ? `+${factor.points}` : factor.points}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* History Timeline */}
              <div>
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  <History className="h-3.5 w-3.5" />
                  Order history
                </h3>
                <ol className="space-y-3 border-l border-[var(--border)] pl-4">
                  {detail!.history.map((item) => (
                    <li key={item.id} className="relative text-xs">
                      <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[var(--accent)]" />
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-semibold text-[var(--ink)]">
                          {formatActionLabel(item.action)}
                          {item.fromStage && item.toStage && item.fromStage !== item.toStage
                            ? `: ${STAGE_LABELS[item.fromStage as OrderStage] ?? item.fromStage} → ${STAGE_LABELS[item.toStage as OrderStage] ?? item.toStage}`
                            : item.toStage && !item.fromStage
                              ? `: ${STAGE_LABELS[item.toStage as OrderStage] ?? item.toStage}`
                              : ""}
                        </span>
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          {new Intl.DateTimeFormat("en-GB", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(item.changedAt))}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[var(--ink-muted)]">
                        by <span className="font-medium text-[var(--ink)]">{item.actor}</span>
                      </p>
                      {item.reason && (
                        <p className="mt-0.5 text-[var(--ink)]">Reason: {item.reason}</p>
                      )}
                      {item.note && (
                        <p className="mt-0.5 text-[var(--ink-muted)]">{item.note}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
