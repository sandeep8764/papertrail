"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  ChevronRight,
  Copy,
  ListFilter,
  Search,
  Sparkles,
} from "lucide-react";
import {
  ALL_STAGES,
  SERVICE_LABELS,
  STAGE_LABELS,
  type ServiceType,
} from "@/lib/domain";
import { formatShortDate } from "@/lib/dates";
import type { OrdersListResponse } from "@/lib/orders-service";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import { RiskBadge, StageBadge } from "./StatusBadge";

interface OpsDashboardProps {
  initialData: OrdersListResponse;
}

export function OpsDashboard({ initialData }: OpsDashboardProps) {
  const [data, setData] = useState<OrdersListResponse>(initialData);
  const [stageFilter, setStageFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [focusOnly, setFocusOnly] = useState(false);
  const [focusLimit, setFocusLimit] = useState(initialData.metrics.focusLimit);
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (stageFilter !== "ALL") params.set("stage", stageFilter);
      if (riskFilter !== "ALL") params.set("risk", riskFilter);
      if (search.trim()) params.set("search", search.trim());
      if (focusOnly) params.set("focus", "true");
      params.set("limit", String(focusLimit));

      const res = await fetch(`/api/orders?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to load orders.");
      }
      setData(json as OrdersListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [stageFilter, riskFilter, search, focusOnly, focusLimit]);

  useEffect(() => {
    const handle = setTimeout(() => {
      fetchOrders();
    }, 120);
    return () => clearTimeout(handle);
  }, [fetchOrders]);

  const { metrics } = data;
  const hasFilters =
    stageFilter !== "ALL" || riskFilter !== "ALL" || search.trim() !== "" || focusOnly;

  function resetFilters() {
    setStageFilter("ALL");
    setRiskFilter("ALL");
    setSearch("");
    setFocusOnly(false);
  }

  return (
    <div className="space-y-6">
      {/* Page Intro */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Operations queue
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Working-day SLA targets (Mon–Fri, excluding public holidays). Ranked by urgency and actionability.
          </p>
        </div>

        {/* Part 2 Toggle */}
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setFocusOnly(false)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              !focusOnly
                ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            All orders ({metrics.total})
          </button>
          <button
            type="button"
            onClick={() => setFocusOnly(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              focusOnly
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            9 AM Focus Top {focusLimit}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            resetFilters();
          }}
          className="rounded-xl border border-[var(--border)] bg-white p-4 text-left transition hover:border-[var(--accent)]/40"
        >
          <span className="text-xs font-medium text-[var(--ink-muted)]">Open orders</span>
          <p className="mt-1 text-2xl font-semibold text-[var(--ink)]">
            {metrics.openCount}
          </p>
          <span className="text-[11px] text-[var(--ink-muted)]">
            {metrics.deliveredCount} delivered
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFocusOnly(false);
            setStageFilter("ALL");
            setRiskFilter(riskFilter === "LATE" ? "ALL" : "LATE");
          }}
          className={`rounded-xl border p-4 text-left transition ${
            riskFilter === "LATE"
              ? "border-rose-400 bg-rose-50"
              : "border-[var(--border)] bg-white hover:border-rose-300"
          }`}
        >
          <span className="text-xs font-medium text-rose-700">Late</span>
          <p className="mt-1 text-2xl font-semibold text-rose-700">
            {metrics.lateCount}
          </p>
          <span className="text-[11px] text-rose-600/80">Past SLA due date</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFocusOnly(false);
            setStageFilter("ALL");
            setRiskFilter(riskFilter === "AT_RISK" ? "ALL" : "AT_RISK");
          }}
          className={`rounded-xl border p-4 text-left transition ${
            riskFilter === "AT_RISK"
              ? "border-amber-400 bg-amber-50"
              : "border-[var(--border)] bg-white hover:border-amber-300"
          }`}
        >
          <span className="text-xs font-medium text-amber-800">At risk</span>
          <p className="mt-1 text-2xl font-semibold text-amber-800">
            {metrics.atRiskCount}
          </p>
          <span className="text-[11px] text-amber-700/80">Due within 2 wd</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFocusOnly(false);
            setRiskFilter("ALL");
            setStageFilter(stageFilter === "ON_HOLD" ? "ALL" : "ON_HOLD");
          }}
          className={`rounded-xl border p-4 text-left transition ${
            stageFilter === "ON_HOLD"
              ? "border-purple-400 bg-purple-50"
              : "border-[var(--border)] bg-white hover:border-purple-300"
          }`}
        >
          <span className="text-xs font-medium text-purple-800">On hold</span>
          <p className="mt-1 text-2xl font-semibold text-purple-800">
            {metrics.onHoldCount}
          </p>
          <span className="text-[11px] text-purple-700/80">Paused orders</span>
        </button>

        <div className="rounded-xl border border-[var(--border)] bg-white p-4">
          <span className="text-xs font-medium text-[var(--ink-muted)]">Data alerts</span>
          <p className="mt-1 text-2xl font-semibold text-[var(--ink)]">
            {metrics.alertCount}
          </p>
          <span className="text-[11px] text-[var(--ink-muted)]">
            Duplicates, missing reason, tight date
          </span>
        </div>
      </div>

      {/* Focus Queue Explainer Banner */}
      {focusOnly && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/5 px-4 py-3 text-sm">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div>
              <p className="font-medium text-[var(--ink)]">
                Showing your top {Math.min(focusLimit, metrics.openCount)} of{" "}
                {metrics.openCount} open orders for 9 AM
              </p>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Prioritizes overdue and due-soon orders you can move right now (e.g. ready-to-dispatch{" "}
                <span className="font-medium">Issued</span> orders and missing-reason holds), while deferring normal waiting holds. Click any row for its full score breakdown.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="focus-limit" className="text-[var(--ink-muted)]">
              Daily capacity:
            </label>
            <select
              id="focus-limit"
              value={focusLimit}
              onChange={(e) => setFocusLimit(Number(e.target.value))}
              className="rounded-lg border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            >
              <option value={5}>5 orders</option>
              <option value={10}>10 orders</option>
              <option value={15}>15 orders</option>
            </select>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference, customer, or email..."
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2 pl-9 pr-3 text-sm outline-none transition focus:border-[var(--accent)] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ListFilter className="h-4 w-4 text-[var(--ink-muted)]" />
          <select
            aria-label="Filter by stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
          >
            <option value="ALL">All stages</option>
            {ALL_STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_LABELS[stage]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by SLA status"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
          >
            <option value="ALL">All statuses</option>
            <option value="LATE_OR_AT_RISK">Late or at risk</option>
            <option value="LATE">Late only</option>
            <option value="AT_RISK">At risk only</option>
            <option value="ON_TRACK">On track</option>
            <option value="DELIVERED">Delivered</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface-muted)]"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Orders Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-3 w-14">Rank</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Due date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Why prioritized</th>
                <th className="px-4 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {data.orders.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-12 text-center text-sm text-[var(--ink-muted)]"
                  >
                    No orders match the current filters.
                  </td>
                </tr>
              ) : (
                data.orders.map((order) => (
                  <tr
                    key={order.reference}
                    onClick={() => setSelectedRef(order.reference)}
                    className={`cursor-pointer transition hover:bg-[var(--bg)]/80 ${
                      loading ? "opacity-75" : ""
                    }`}
                  >
                    <td className="px-4 py-3.5 align-top">
                      {order.priority.rank !== null ? (
                        <span
                          className={`inline-flex h-6 min-w-[2rem] items-center justify-center rounded-md px-1.5 font-mono text-xs font-semibold ${
                            order.priority.inFocusQueue
                              ? "bg-[var(--accent)]/10 text-[var(--accent)]"
                              : "bg-[var(--surface-muted)] text-[var(--ink-muted)]"
                          }`}
                        >
                          #{order.priority.rank}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--ink-muted)]">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-semibold text-[var(--ink)]">
                        {order.reference}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)]">
                        {SERVICE_LABELS[order.service as ServiceType] ?? order.service}
                      </div>
                      {(order.derived.flags.missingHoldReason ||
                        order.derived.flags.possibleDuplicateOf.length > 0 ||
                        order.derived.flags.neededByBeforeSla) && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {order.derived.flags.missingHoldReason && (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800">
                              <AlertCircle className="h-2.5 w-2.5" />
                              No hold reason
                            </span>
                          )}
                          {order.derived.flags.possibleDuplicateOf.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                              <Copy className="h-2.5 w-2.5" />
                              Dup of {order.derived.flags.possibleDuplicateOf.join(", ")}
                            </span>
                          )}
                          {order.derived.flags.neededByBeforeSla && (
                            <span className="inline-flex items-center gap-1 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-medium text-orange-900">
                              <CalendarClock className="h-2.5 w-2.5" />
                              Tight deadline
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-[var(--ink)]">
                        {order.customerName}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)]">
                        {order.normalizedEmail}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <StageBadge stage={order.stage} heldFrom={order.heldFrom} />
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-[var(--ink)]">
                        {formatShortDate(order.derived.dueDate)}
                      </div>
                      {order.neededBy && (
                        <div
                          className={`text-xs ${
                            order.derived.flags.neededByBeforeSla
                              ? "font-medium text-orange-700"
                              : "text-[var(--ink-muted)]"
                          }`}
                        >
                          Needed {formatShortDate(order.neededBy)}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <RiskBadge
                        status={order.derived.riskStatus}
                        workingDaysUntilDue={order.derived.workingDaysUntilDue}
                      />
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap gap-1">
                        {order.priority.reasons.map((reason, idx) => (
                          <span
                            key={idx}
                            className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--ink)]"
                          >
                            {reason}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top text-right">
                      <ChevronRight className="mt-1 inline h-4 w-4 text-[var(--ink-muted)]" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <OrderDetailDrawer
        reference={selectedRef}
        onClose={() => setSelectedRef(null)}
        onOrderUpdated={fetchOrders}
      />
    </div>
  );
}
