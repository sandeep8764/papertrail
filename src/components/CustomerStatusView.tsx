"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  PauseCircle,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { CustomerOrderView } from "@/lib/domain";

const EXAMPLES = [
  { reference: "PT-1001", email: "asha.menon@example.com", label: "Submitted (delayed)" },
  { reference: "PT-1003", email: "mei.tanaka@example.com", label: "Received (case-insensitive email)" },
  { reference: "PT-1004", email: "lucas.pereira@example.com", label: "On hold" },
  { reference: "PT-1005", email: "sara.haddad@example.com", label: "Delivered" },
];

export function CustomerStatusView() {
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<CustomerOrderView | null>(null);

  async function lookup(refValue: string, emailValue: string) {
    setLoading(true);
    setError(null);
    setOrder(null);

    try {
      const res = await fetch("/api/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: refValue, email: emailValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message ??
            "We couldn't find an order matching those details."
        );
        return;
      }
      setOrder(data.order as CustomerOrderView);
    } catch {
      setError("Something went wrong checking your order. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    lookup(reference, email);
  }

  return (
    <div className="mx-auto max-w-2xl py-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--ink)]">
          Track your order
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          Enter your PaperTrail order reference and email address to see the latest update.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-xs space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="status-ref"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Order reference
            </label>
            <input
              id="status-ref"
              type="text"
              required
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. PT-1001"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--accent)] focus:bg-white"
            />
          </div>
          <div>
            <label
              htmlFor="status-email"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Email address
            </label>
            <input
              id="status-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--accent)] focus:bg-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          <Search className="h-4 w-4" />
          {loading ? "Checking status..." : "Check status"}
        </button>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-3 text-xs text-[var(--ink-muted)]">
          <span>Sample orders:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.reference}
              type="button"
              onClick={() => {
                setReference(ex.reference);
                setEmail(ex.email);
                lookup(ex.reference, ex.email);
              }}
              className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] transition hover:bg-[var(--accent)]/15 hover:text-[var(--accent)]"
            >
              {ex.reference} · {ex.label}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      {order && (
        <div className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-xs space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                {order.reference} · {order.serviceLabel}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-[var(--ink)]">
                Hi {order.customerFirstName} — {order.statusHeadline.toLowerCase()}
              </h2>
              <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-[var(--ink-muted)]">
                {order.statusDescription}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                order.isDelivered
                  ? "bg-emerald-50 text-emerald-700"
                  : order.isOnHold
                    ? "bg-purple-50 text-purple-800"
                    : "bg-[var(--accent)]/10 text-[var(--accent)]"
              }`}
            >
              {order.isDelivered ? (
                <Check className="h-3.5 w-3.5" />
              ) : order.isOnHold ? (
                <PauseCircle className="h-3.5 w-3.5" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
              {order.isDelivered
                ? "Complete"
                : order.isOnHold
                  ? "Action paused"
                  : "In progress"}
            </span>
          </div>

          {order.holdMessage && (
            <div className="rounded-xl border border-purple-200 bg-purple-50 px-4 py-3.5 text-sm text-purple-900">
              {order.holdMessage}
            </div>
          )}

          {order.isDelayed && !order.isOnHold && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              This order is taking a little longer than our usual estimate. Our team is actively following up to get it completed as soon as possible.
            </div>
          )}

          {/* Friendly Progress Tracker */}
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              Progress
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {order.progressSteps.map((step, index) => (
                <div key={step.label} className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
                      step.state === "completed"
                        ? "bg-emerald-600 text-white"
                        : step.state === "paused"
                          ? "bg-purple-600 text-white"
                          : step.state === "current"
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--surface-muted)] text-[var(--ink-muted)]"
                    }`}
                  >
                    {step.state === "completed" ? (
                      <Check className="h-4 w-4" />
                    ) : step.state === "paused" ? (
                      <PauseCircle className="h-4 w-4" />
                    ) : (
                      index + 1
                    )}
                  </div>
                  <span
                    className={`mt-2 text-[11px] leading-tight ${
                      step.state === "upcoming"
                        ? "text-[var(--ink-muted)]"
                        : "font-medium text-[var(--ink)]"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Dates */}
          <div className="grid gap-3 rounded-xl bg-[var(--bg)] p-4 text-sm sm:grid-cols-3">
            <div>
              <span className="text-xs text-[var(--ink-muted)]">Order received</span>
              <p className="mt-0.5 font-medium text-[var(--ink)]">
                {order.receivedDateLabel}
              </p>
            </div>
            <div>
              <span className="text-xs text-[var(--ink-muted)]">
                {order.isDelivered ? "Completed" : "Estimated completion"}
              </span>
              <p className="mt-0.5 font-medium text-[var(--ink)]">
                {order.isDelivered ? "Delivered" : order.estimatedCompletionLabel}
              </p>
            </div>
            <div>
              <span className="text-xs text-[var(--ink-muted)]">Next step</span>
              <p className="mt-0.5 font-medium text-[var(--ink)]">
                {order.nextStepLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
            <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
            <span>
              For your privacy, only your order reference and matching email address can view this status.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
