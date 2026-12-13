import type { Config } from "./config.js";
import type { GlanceSettings, Location } from "./store.js";

/**
 * At-a-glance info for Home Mode: weather (+ severe weather alerts) and optional news headlines.
 * Fetched by the server and cached, so the iPad makes one small request and nothing needs a key.
 *
 * Weather: US National Weather Service (api.weather.gov). Free, no key, US only (like Away).
 * News: RSS headlines from a short fixed list of sources. Off by default.
 */
export type Fetcher = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<any>; text(): Promise<string> }>;

export const NEWS_SOURCES: Record<string, { name: string; url: string }> = {
  npr: { name: "NPR", url: "https://feeds.npr.org/1001/rss.xml" },
  "bbc-world": { name: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  "bbc-us": { name: "BBC US & Canada", url: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml" },
  nyt: { name: "New York Times", url: "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml" },
};

export interface Weather {
  location: string | null;
  now: { temperatureF: number | null; summary: string; icon: string; isDaytime: boolean } | null;
  /** Next few 12-hour periods: "Tonight", "Friday", ... */
  periods: { name: string; temperatureF: number; summary: string; icon: string; precipitationChance: number | null }[];
  alerts: { event: string; severity: string; headline: string; ends: string | null }[];
  updatedAt: string;
  attribution: string;
}

export interface Headline { title: string; source: string; url: string; publishedAt: string | null }

export class Glance {
  private cache = new Map<string, { at: number; value: unknown }>();

  constructor(private readonly cfg: Config, private readonly fetcher: Fetcher = fetch as unknown as Fetcher) {}

  private async cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
    try {
      const value = await load();
      this.cache.set(key, { at: Date.now(), value });
      return value;
    } catch (e) {
      if (hit) return hit.value as T; // stale beats nothing on a kitchen display
      throw e;
    }
  }

  private async getJson(url: string): Promise<any> {
    const ua = `Away home phone (self-hosted)${this.cfg.nwsContact ? `, ${this.cfg.nwsContact}` : ""}`;
    const r = await this.fetcher(url, { headers: { "User-Agent": ua, Accept: "application/geo+json" } });
    if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
    return r.json();
  }

  async weather(loc: Location): Promise<Weather> {
    const key = `${loc.latitude},${loc.longitude}`;
    const point = await this.cached(`points:${key}`, 24 * 3600_000, () => this.getJson(`https://api.weather.gov/points/${key}`));
    const p = point.properties ?? {};
    if (!p.forecast) throw new Error("This location isn't covered by the US National Weather Service.");
    const [forecast, hourly, alerts] = await Promise.all([
      this.cached(`forecast:${key}`, 15 * 60_000, () => this.getJson(p.forecast)),
      p.forecastHourly ? this.cached(`hourly:${key}`, 15 * 60_000, () => this.getJson(p.forecastHourly)).catch(() => null) : null,
      this.cached(`alerts:${key}`, 5 * 60_000, () => this.getJson(`https://api.weather.gov/alerts/active?point=${key}`)).catch(() => null),
    ]);
    const nowPeriod = hourly?.properties?.periods?.[0];
    const rel = p.relativeLocation?.properties;
    return {
      location: loc.label ?? (rel ? `${rel.city}, ${rel.state}` : null),
      now: nowPeriod
        ? { temperatureF: toF(nowPeriod.temperature, nowPeriod.temperatureUnit), summary: nowPeriod.shortForecast, icon: iconFor(nowPeriod.shortForecast), isDaytime: Boolean(nowPeriod.isDaytime) }
        : null,
      periods: (forecast.properties?.periods ?? []).slice(0, 4).map((x: any) => ({
        name: String(x.name),
        temperatureF: toF(x.temperature, x.temperatureUnit) ?? 0,
        summary: String(x.shortForecast),
        icon: iconFor(String(x.shortForecast)),
        precipitationChance: x.probabilityOfPrecipitation?.value ?? null,
      })),
      alerts: (alerts?.features ?? [])
        .map((f: any) => f.properties)
        .filter((a: any) => a && ["Extreme", "Severe", "Moderate"].includes(a.severity))
        .slice(0, 3)
        .map((a: any) => ({ event: String(a.event), severity: String(a.severity), headline: String(a.headline ?? a.event), ends: isoOrNull(a.ends ?? a.expires) })),
      updatedAt: new Date().toISOString(),
      attribution: "National Weather Service",
    };
  }

  async news(settings: GlanceSettings, limit = 8): Promise<Headline[]> {
    const lists = await Promise.all(
      settings.newsSources
        .filter((id) => NEWS_SOURCES[id])
        .map((id) =>
          this.cached(`news:${id}`, 20 * 60_000, async () => {
            const r = await this.fetcher(NEWS_SOURCES[id].url, { headers: { "User-Agent": "Away home phone (self-hosted)" } });
            if (!r.ok) throw new Error(`${id} → HTTP ${r.status}`);
            return parseRss(await r.text(), NEWS_SOURCES[id].name);
          }).catch((e) => { console.warn("[news]", (e as Error).message); return [] as Headline[]; }),
        ),
    );
    // Interleave sources so one feed doesn't take every slot.
    const out: Headline[] = [];
    for (let i = 0; out.length < limit && lists.some((l) => l[i]); i++) {
      for (const l of lists) if (l[i] && out.length < limit) out.push(l[i]);
    }
    return out;
  }
}

/** Minimal RSS 2.0 reader: titles, links and dates of <item>s. */
export function parseRss(xml: string, source: string): Headline[] {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? [];
  return items.slice(0, 15).map((item) => {
    const tag = (name: string) => {
      const m = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
      return m ? decode(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").trim()) : "";
    };
    const pub = tag("pubDate");
    const d = pub ? new Date(pub) : null;
    return { title: tag("title"), source, url: tag("link"), publishedAt: d && !isNaN(+d) ? d.toISOString() : null };
  }).filter((h) => h.title && /^https:\/\//.test(h.url));
}

function decode(s: string) {
  return s.replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function toF(t: unknown, unit: unknown): number | null {
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return unit === "C" ? Math.round(n * 9 / 5 + 32) : Math.round(n);
}

/** SF Symbol name for the iPad, from NWS's short forecast text. */
export function iconFor(summary: string): string {
  const s = summary.toLowerCase();
  if (/thunder/.test(s)) return "cloud.bolt.rain.fill";
  if (/snow|flurr|sleet|ice/.test(s)) return "cloud.snow.fill";
  if (/rain|shower|drizzle/.test(s)) return "cloud.rain.fill";
  if (/fog|haze|smoke/.test(s)) return "cloud.fog.fill";
  if (/wind|breez/.test(s)) return "wind";
  if (/partly|mostly sunny|mostly clear/.test(s)) return "cloud.sun.fill";
  if (/cloud|overcast/.test(s)) return "cloud.fill";
  return "sun.max.fill";
}

function isoOrNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return isNaN(+d) ? null : d.toISOString();
}
