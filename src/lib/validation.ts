import { z } from "zod";
import { ACTIVE_STAGES } from "./domain";

export const actorSchema = z
  .string()
  .trim()
  .min(1, "Please enter your name so this change is recorded in order history.")
  .max(80, "Name must be 80 characters or fewer.");

export const advanceOrderSchema = z.object({
  actor: actorSchema,
  expectedNextStage: z.enum(ACTIVE_STAGES).optional(),
  note: z.string().trim().max(300).optional(),
});

export const holdOrderSchema = z.object({
  actor: actorSchema,
  reason: z
    .string()
    .trim()
    .min(1, "A reason is required to place an order on hold.")
    .max(300, "Reason must be 300 characters or fewer."),
});

export const releaseOrderSchema = z.object({
  actor: actorSchema,
  note: z.string().trim().max(300).optional(),
});

export const updateHoldReasonSchema = z.object({
  actor: actorSchema,
  reason: z
    .string()
    .trim()
    .min(1, "Please enter a non-empty hold reason.")
    .max(300, "Reason must be 300 characters or fewer."),
});

export const customerLookupSchema = z.object({
  reference: z
    .string()
    .trim()
    .min(1, "Please enter your order reference."),
  email: z
    .string()
    .trim()
    .min(1, "Please enter the email address used for your order."),
});
