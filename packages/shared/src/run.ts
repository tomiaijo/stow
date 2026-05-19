import { z } from "zod";

export const runStatusValues = [
  "draft",
  "queued",
  "processing",
  "completed",
  "failed",
] as const;

export const uploadKindValues = [
  "sales",
  "inventory",
  "inbound",
  "item_master",
] as const;

export const riskModeValues = ["conservative", "aggressive"] as const;

export const runStatusSchema = z.enum(runStatusValues);
export const uploadKindSchema = z.enum(uploadKindValues);
export const riskModeSchema = z.enum(riskModeValues);

export const organizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
});

export const runSettingsSchema = z.object({
  cashBudget: z.number().positive(),
  defaultLeadTimeDays: z.number().int().positive().default(14),
  reviewPeriodDays: z.number().int().positive().default(14),
  supplierName: z.string().min(1),
  targetServiceLevel: z.number().min(0.5).max(0.999).default(0.95),
  riskMode: riskModeSchema.default("conservative"),
});

export const runSummarySchema = z.object({
  createdAt: z.string(),
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  status: runStatusSchema,
  supplierName: z.string().nullable(),
});

export type Organization = z.infer<typeof organizationSchema>;
export type RiskMode = z.infer<typeof riskModeSchema>;
export type RunSettings = z.infer<typeof runSettingsSchema>;
export type RunStatus = z.infer<typeof runStatusSchema>;
export type RunSummary = z.infer<typeof runSummarySchema>;
export type UploadKind = z.infer<typeof uploadKindSchema>;
