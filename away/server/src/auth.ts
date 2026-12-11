import type { NextFunction, Request, Response } from "express";
import type { Config } from "./config.js";
import type { Store } from "./store.js";
import type { TelephonyProvider } from "./telephony/index.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      device?: { id: string; name: string };
    }
  }
}

/** Requires `Authorization: Bearer <deviceToken>` from a paired iPad. */
export function requireDevice(store: Store) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) return res.status(401).json({ error: "missing_device_token" });
    const device = await store.deviceForToken(token);
    if (!device) return res.status(401).json({ error: "unknown_device" });
    req.device = device;
    next();
  };
}

/**
 * Rejects webhook requests that weren't signed by the telephony provider.
 * Providers sign the full public URL they called, so we rebuild it from PUBLIC_BASE_URL
 * (behind ngrok, req.protocol/host would be the local ones and never match).
 */
export function requireProviderSignature(cfg: Config, provider: TelephonyProvider) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!cfg.validateWebhookSignatures) return next();
    if (!provider.verifyWebhook(req, cfg.publicBaseUrl + req.originalUrl)) {
      console.warn(`[${provider.name}] rejected unsigned/invalid webhook ${req.method} ${req.originalUrl}. ` +
        `If this is a real ${provider.name} request, check PUBLIC_BASE_URL (${cfg.publicBaseUrl}) matches the URL configured with the provider.`);
      return res.status(403).type("text/plain").send("Invalid webhook signature");
    }
    next();
  };
}

/** Tiny fixed-window limiter for the pairing endpoint (6-digit codes must not be brute-forced). */
export function rateLimit(maxPerWindow: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? "unknown";
    const nowMs = Date.now();
    const h = hits.get(key);
    if (!h || h.resetAt < nowMs) {
      hits.set(key, { count: 1, resetAt: nowMs + windowMs });
      return next();
    }
    h.count += 1;
    if (h.count > maxPerWindow) return res.status(429).json({ error: "too_many_attempts" });
    next();
  };
}
