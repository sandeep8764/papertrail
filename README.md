# PaperTrail — Order Tracking App

Internal operations dashboard, **9 AM Focus Queue**, and customer-facing status tracker for PaperTrail official document orders (`POLICE_CERT`, `APOSTILLE`, `FINGERPRINT`).

Built with **Next.js (App Router)**, **TypeScript**, **Prisma ORM + SQLite**, **Zod**, **Tailwind CSS**, and **Vitest**.

---

## Quick Start (3 commands)

```bash
npm install
npm run setup
npm run dev
```

- Open the operations dashboard at [http://localhost:3000](http://localhost:3000)
- Open the customer status page at [http://localhost:3000/status](http://localhost:3000/status)
- Run the automated tests anytime with:

```bash
npm test
```

*(Other useful scripts: `npm run typecheck`, `npm run build`, `npm run db:seed` — the seed script is idempotent and safe to re-run.)*

### Changing "Today"

The simulated current date defaults to **Monday 11 January 2027** (`2027-01-11`). It lives in one place:

- Edit `DEFAULT_TODAY` in [`src/lib/config.ts`](src/lib/config.ts), **or**
- Set the `APP_TODAY=YYYY-MM-DD` environment variable before starting the app.

All SLA due dates, late/at-risk badges, stale-stage counts, and Focus Queue rankings update automatically from this single value.

---

## API Overview (Server-Side Rule Enforcement)

Every state change runs inside a `prisma.$transaction` that updates the `Order` and inserts an immutable `OrderHistory` record atomically. Invalid requests are rejected even when called directly via `curl` or Postman:

| Endpoint | Purpose | Rules enforced |
| --- | --- | --- |
| `GET /api/orders` | List orders (`?stage=`, `?risk=`, `?focus=true`, `?limit=10`, `?search=`) | Rejects unknown stage/risk filters (`400`) |
| `GET /api/orders/:ref` | Full ops view + history timeline | Case-insensitive reference (`404` if missing) |
| `POST /api/orders/:ref/advance` | Move forward exactly one stage | Requires `actor`; rejects `ON_HOLD`, `DELIVERED`, or mismatched `expectedNextStage` (`409`) |
| `POST /api/orders/:ref/hold` | Put order on hold | Requires `actor` and non-empty `reason` (`400`); rejects `DELIVERED` or already `ON_HOLD` (`409`) |
| `POST /api/orders/:ref/release` | Return `ON_HOLD` order to `heldFrom` | Requires `actor`; rejects non-held orders or missing valid `heldFrom` (`409`) |
| `PATCH /api/orders/:ref/hold-reason` | Backfill/update reason on an `ON_HOLD` order | Requires `actor` and non-empty `reason`; rejects non-held orders (`409`) |
| `POST /api/status` | Customer lookup (`{ reference, email }`) | Normalizes casing/whitespace; generic `404` on mismatch; returns sanitized customer-only view |

---

## Decisions Where Rules or Data Were Unclear

1. **Email casing & trailing whitespace (`PT-1003` — `"Mei.Tanaka@Example.com "`)**  
   Stored trimmed display email and a separate indexed `normalizedEmail` (trimmed + lowercased). Customer lookup normalizes input the same way, so `mei.tanaka@example.com` matches reliably.
2. **Weekend receipt date (`PT-1006` — Saturday `2027-01-02`)**  
   Followed "Day 1 is the first working day after the order is received" strictly: Day 1 starts on Monday `2027-01-04`, so the 10-working-day due date is Friday `2027-01-15`. Surfaced an informational note in the detail drawer.
3. **Possible duplicate orders (`PT-1007` & `PT-1008` — Priya Nair)**  
   Kept **both** records instead of silently deleting one (a customer may legitimately need two fingerprint sets). Added automatic duplicate detection (matching `normalizedEmail + service + receivedOn`) that flags both rows in the ops UI so the team confirms before doing duplicate work.
4. **Legacy `ON_HOLD` order with no reason (`PT-1009` — `holdReason: null`)**  
   Imported the row intact instead of failing the seed. Flagged it visibly as `"No hold reason"`, surfaced it in the Focus Queue so it gets triaged, and added `PATCH /api/orders/:ref/hold-reason` so ops can backfill a reason without releasing the hold. New holds without a reason are strictly rejected (`400`).
5. **Customer `neededBy` earlier than SLA (`PT-1011`, plus `PT-1007`/`PT-1008`)**  
   Did **not** overwrite the standard SLA due date. Instead, flagged orders where `neededBy < dueDate` as `"Tight deadline"` with the exact gap in working days so ops can expedite or reset customer expectations early.
6. **SLA clock while `ON_HOLD` (`PT-1004`, `PT-1009`)**  
   Kept the SLA clock running instead of pausing it during a hold. From a customer's perspective, their target date hasn't moved, and pausing clocks automatically would make it easy to hide late orders by parking them on hold.
7. **Customer status privacy (`/status`)**  
   The API returns a dedicated projection (`toCustomerOrderView`) that omits staff names, internal audit logs, priority scores/ranks, duplicate warnings, internal SLA labels (`LATE`/`AT_RISK`), and raw enum codes. It also returns a generic `404` when reference + email don't match so callers can't probe which references exist. *(Trade-off: raw `holdReason` is currently shown to the customer when present so cases like `PT-1004` "Passport scan unreadable" are actionable; in production I'd split `internalHoldNote` from `customerHoldMessage`.)*
8. **Delivered orders (`PT-1005`)**  
   Never flagged as late or at risk regardless of `receivedOn`, excluded from the Focus Queue, and locked against any further stage advances or holds.
9. **Working-day arithmetic timezone safety**  
   All date math operates on `YYYY-MM-DD` strings converted to UTC midnight (`src/lib/dates.ts`), avoiding local-timezone off-by-one bugs.

---

## Part 2: Solving the 9 AM Focus Problem (≤ 200 words)

The **9 AM Focus Top 10** toggle ranks open orders by **urgency × actionability** using a transparent point score (visible in each order's drawer) rather than sorting only by oldest receipt date:

- **SLA & customer urgency:** Overdue orders score highest (capped so ancient stalls don't drown everything), followed by due today, due in 1–2 working days, and tight `neededBy` dates.
- **Actionability at 9 AM:** `ISSUED` orders get a quick-win boost (one step from delivered, like `PT-1010`). `RECEIVED` and `DOCS_CHECKED` get a boost because ops controls them. `SUBMITTED` orders are slightly discounted since they wait on external authorities.
- **Smart hold handling:** Normal `ON_HOLD` orders waiting on customers (`PT-1004`) are pushed down so they don't waste morning slots, while legacy holds missing a reason (`PT-1009`) are boosted for immediate triage.
- **Risk flags:** Stale orders (≥ 3 wd in stage) and possible duplicates (`PT-1007`/`PT-1008`) get a small nudge so they aren't forgotten.

**Where it picks badly:** If a customer has a hard visa interview or flight tomorrow that isn't reflected properly (or if 10 orders all sit in `ISSUED` vs 1 complex police certificate needing early submission), the score doesn't account for real-world consequence or effort per order.

**What I'd ask her first:** How many minutes does each stage take? Can ops actually speed up `SUBMITTED` applications, or only chase them? And are holds always waiting on customers, or sometimes internal blockers?

---

## New Tool Learned

- **Tool:** **Prisma ORM** (with SQLite)
- **How I learned it:** Read Prisma's schema/relations docs, set up `Order` and `OrderHistory` models in `prisma/schema.prisma`, wrote an idempotent seed script in `prisma/seed.ts`, and used `prisma.$transaction` for atomic state + audit updates.
- **One thing that confused me:** *(Personalize before submitting — e.g., understanding the difference between `prisma db push` for rapid local SQLite setup vs `prisma migrate dev` for tracked production migrations, and why `npx tsx` is needed to run a TypeScript seed script cleanly on Node 22.)*

---

## How I Used AI

*(Personalize this section honestly in your own words before submitting.)*

- **What AI helped with:** Scaffolding the Next.js + Prisma project, drafting the pure TypeScript working-day math, API route handlers, Tailwind UI components, and Vitest test suite.
- **What I checked:** Verified every sample order's due date by hand against the calendar (especially `PT-1006` Saturday receipt, `PT-1001`/`PT-1009` year-boundary counts, and `PT-1002` due today), tested invalid API calls directly (`POST /advance` on `ON_HOLD`, `POST /hold` with blank reason, mismatched `/api/status` email), and inspected the `/api/status` JSON payload to verify no internal fields leak.
- **One thing changed / caught:** *(Add a specific example you reviewed or changed while testing/walking through the code — e.g., checking how `holdReason` behaves on the customer status page vs separating internal notes from customer-facing messages, or adjusting the Focus Queue score weight so `PT-1009` surfaced above `PT-1004`.)*

---

## Unfinished Work, Next Steps & Time Spent

- **What's unfinished:**
  - Creating new orders from the UI (only seeded from `orders.json` today).
  - Separate `internalHoldNote` vs `customerHoldMessage` fields on `ON_HOLD` orders.
  - Real authentication/authorization instead of a typed operator name.
  - Integration tests that hit the HTTP routes against an isolated test SQLite DB (current Vitest suite tests the pure date, domain, privacy, and ranking modules).
  - Pagination/virtualization if order volume grows beyond a few hundred rows.
- **What I'd do next:**
  - Add optimistic concurrency (`version` field) for simultaneous ops editors.
  - Add a "Bulk actions" or "Batch by service/authority" mode to the 9 AM Focus Queue.
  - Add automated customer email notifications on stage changes and holds (using a queue like BullMQ + Redis).
- **Approximate time spent:** *(Fill in your actual time, e.g. ~5 hours across setup, core rules, UI, Part 2, tests, and video.)*

---

## Demo Video Checklist (3–5 minutes)

Before recording, double-check you show:
1. Ops dashboard with `PT-1001`–`PT-1012` (late/at-risk filters, data alerts for `PT-1007`/`PT-1008`, `PT-1009`, `PT-1011`).
2. **9 AM Focus Top 10** view and score breakdown drawer.
3. Moving an order forward, holding it with a reason, releasing it, and checking the audit timeline.
4. Direct invalid API call failing cleanly (e.g., holding a `DELIVERED` order or omitting a hold reason).
5. Customer status page with `PT-1003` (normalized email), `PT-1004` (on hold), and `PT-1005` (delivered).
6. Code walkthrough of the piece you're proudest of (e.g., `src/lib/domain.ts` or `src/lib/priority.ts`).
