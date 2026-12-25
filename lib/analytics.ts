export const EVENTS = ["page_view", "request_started", "request_submitted", "payment_submitted", "contact_click"] as const;
export type EventName = (typeof EVENTS)[number];

export const analyticsIds = () => ({
  ga: /^G-[A-Z0-9]+$/.exec(process.env.GA_MEASUREMENT_ID ?? "")?.[0] ?? "",
  ads: /^AW-\d+$/.exec(process.env.GOOGLE_ADS_ID ?? "")?.[0] ?? "",
});
export const analyticsEnabled = () => Boolean(analyticsIds().ga || analyticsIds().ads);

const CAMPAIGN = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "gbraid", "wbraid"];
const VIN_LIKE = /(^|[^A-Z0-9])[A-HJ-NPR-Z0-9]{17}(?![A-Z0-9])/i;

/** Known pages and campaign tags only. Anything shaped like a VIN or an email is dropped. */
export function safeLocation(origin: string, pathname: string, search: string): string {
  const path = /^\/(ro(\/|$))?(order|track|terms|privacy-policy)?$/.test(pathname) ? pathname : "/other";
  const src = new URLSearchParams(search), out = new URLSearchParams();
  for (const k of CAMPAIGN) {
    const v = src.get(k);
    if (v && v.length <= 200 && /^[\w.\-~ ]+$/.test(v) && !VIN_LIKE.test(v)) out.set(k, v);
  }
  return `${origin}${path}${out.size ? `?${out}` : ""}`;
}
