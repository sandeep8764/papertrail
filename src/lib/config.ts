/**
 * Single source of truth for runtime configuration.
 *
 * Change DEFAULT_TODAY here (or set the APP_TODAY environment variable in YYYY-MM-DD format)
 * to evaluate all SLA due dates, late/at-risk flags, and Focus Queue rankings on a different date.
 */
export const DEFAULT_TODAY = "2027-01-11";

export function getToday(): string {
  const envDate = process.env.APP_TODAY?.trim();
  if (envDate && /^\d{4}-\d{2}-\d{2}$/.test(envDate)) {
    return envDate;
  }
  return DEFAULT_TODAY;
}

export const SLA_WORKING_DAYS = {
  POLICE_CERT: 10,
  APOSTILLE: 7,
  FINGERPRINT: 3,
} as const;

export const AT_RISK_WINDOW_WORKING_DAYS = 2;

export const STALE_STAGE_WORKING_DAYS = 3;

export const DEFAULT_FOCUS_LIMIT = 10;
