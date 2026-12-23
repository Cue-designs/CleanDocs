import { useEffect, useState } from "react";
import { PLAN_LIMITS, PRO_PRICES } from "../../shared/plans";
import { api } from "./api";
import type { AppConfig } from "./types";

const FALLBACK: AppConfig = {
  googleEnabled: false,
  billingEnabled: false,
  contactEmail: null,
  prices: PRO_PRICES,
  limits: PLAN_LIMITS,
};

let pending: Promise<AppConfig> | undefined;

function loadConfig(): Promise<AppConfig> {
  pending ??= api<AppConfig>("/config").catch(() => FALLBACK);
  return pending;
}

/** Server feature flags (Google sign-in, billing) loaded once per page load. */
export function useConfig(): AppConfig | null {
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => {
    let active = true;
    loadConfig().then((value) => {
      if (active) setConfig(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return config;
}
