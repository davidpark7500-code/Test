import type { Config } from "../config.js";
import { TwilioProvider } from "./twilio.js";
import type { TelephonyProvider } from "./types.js";

export type { TelephonyProvider } from "./types.js";

/** Picks the provider named by TELEPHONY_PROVIDER. Only "twilio" is implemented so far. */
export function createTelephonyProvider(cfg: Config): TelephonyProvider {
  switch (cfg.provider) {
    case "twilio":
      return new TwilioProvider(cfg);
    default:
      throw new Error(`TELEPHONY_PROVIDER "${cfg.provider}" is not implemented. Supported: twilio`);
  }
}
