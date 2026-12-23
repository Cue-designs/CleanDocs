import type { PlanId, PlanLimits } from "../../shared/plans";

export interface DocOptions {
  rootName?: string;
  style?: "interface" | "type";
  exportTypes?: boolean;
  readonly?: boolean;
}

export interface DocSummary {
  id: string;
  title: string;
  sizeBytes: number;
  shareId: string | null;
  createdAt: string;
  updatedAt: string;
  readOnly: boolean;
}

export interface Doc extends DocSummary {
  json: string;
  descriptions: Record<string, string>;
  options: DocOptions;
}

export interface SharedDoc {
  title: string;
  json: string;
  descriptions: Record<string, string>;
  options: DocOptions;
  updatedAt: string;
}

export interface AppConfig {
  googleEnabled: boolean;
  billingEnabled: boolean;
  contactEmail: string | null;
  prices: { month: number; year: number };
  limits: Record<PlanId, PlanLimits>;
}

export interface Me {
  plan: PlanId;
  limits: PlanLimits;
  usage: { docs: number };
  subscription: {
    status: string | null;
    interval: "month" | "year" | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  hasPassword: boolean;
  isAdmin: boolean;
}
