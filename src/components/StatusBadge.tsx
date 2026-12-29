import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
} from "lucide-react";
import {
  STAGE_LABELS,
  type OrderStage,
  type RiskStatus,
} from "@/lib/domain";

export function StageBadge({
  stage,
  heldFrom,
}: {
  stage: string;
  heldFrom?: string | null;
}) {
  const styles: Record<string, string> = {
    RECEIVED: "bg-slate-100 text-slate-700 border-slate-200",
    DOCS_CHECKED: "bg-sky-50 text-sky-800 border-sky-200",
    SUBMITTED: "bg-indigo-50 text-indigo-800 border-indigo-200",
    ISSUED: "bg-teal-50 text-teal-800 border-teal-200",
    DELIVERED: "bg-emerald-50 text-emerald-800 border-emerald-200",
    ON_HOLD: "bg-purple-50 text-purple-800 border-purple-200",
  };

  const label = STAGE_LABELS[stage as OrderStage] ?? stage;
  const heldFromLabel = heldFrom ? STAGE_LABELS[heldFrom as OrderStage] ?? heldFrom : null;

  return (
    <div className="flex flex-col items-start gap-0.5">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[stage] ?? styles.RECEIVED}`}
      >
        {stage === "ON_HOLD" && <PauseCircle className="h-3 w-3" />}
        {label}
      </span>
      {stage === "ON_HOLD" && heldFromLabel && (
        <span className="pl-1 text-[11px] text-[var(--ink-muted)]">
          from {heldFromLabel}
        </span>
      )}
    </div>
  );
}

export function RiskBadge({
  status,
  workingDaysUntilDue,
}: {
  status: RiskStatus;
  workingDaysUntilDue: number;
}) {
  if (status === "LATE") {
    const overdue = Math.abs(workingDaysUntilDue);
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        <AlertTriangle className="h-3 w-3" />
        Late ({overdue} wd)
      </span>
    );
  }
  if (status === "AT_RISK") {
    const detail =
      workingDaysUntilDue === 0
        ? "Due today"
        : `In ${workingDaysUntilDue} wd`;
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <Clock className="h-3 w-3" />
        At risk · {detail}
      </span>
    );
  }
  if (status === "DELIVERED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        Delivered
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      On track · {workingDaysUntilDue} wd
    </span>
  );
}
