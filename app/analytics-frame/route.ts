import crypto from "node:crypto";
import { analyticsEnabled, analyticsIds, EVENTS } from "@/lib/analytics.ts";

export const dynamic = "force-dynamic";

/**
 * The only document where Google code runs. It is an empty page: the request
 * form, order details and messages live in the parent, which never loads a tag.
 * It accepts a fixed list of event names and a cleaned page address, nothing else.
 */
export function GET() {
  if (!analyticsEnabled()) return new Response("Not found", { status: 404 });
  const { ga, ads } = analyticsIds(), nonce = crypto.randomBytes(16).toString("base64");
  const label = (v: string | undefined) => (ads && /^[\w-]+$/.test(v ?? "") ? `${ads}/${v}` : "");
  const cfg = JSON.stringify({ ga, ads, events: EVENTS, conv: { request_submitted: label(process.env.GOOGLE_ADS_REQUEST_LABEL), payment_submitted: label(process.env.GOOGLE_ADS_PAYMENT_LABEL) } });
  const html = `<!doctype html><meta charset="utf-8"><title>Analytics</title><script nonce="${nonce}">
var C=${cfg};window.dataLayer=[];function gtag(){dataLayer.push(arguments)}
gtag('consent','default',{analytics_storage:'granted',ad_storage:'granted',ad_user_data:'granted',ad_personalization:'denied'});
gtag('js',new Date());var ready=false;
addEventListener('message',function(e){
  if(e.origin!==location.origin||e.source!==parent||!e.data||C.events.indexOf(e.data.event)<0||typeof e.data.page!=='string'||e.data.page.indexOf(location.origin+'/')!==0)return;
  gtag('set',{page_location:e.data.page,page_referrer:'',page_title:''});
  if(!ready){ready=true;[C.ga,C.ads].forEach(function(id){if(id)gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false})})}
  gtag('event',e.data.event,{page_location:e.data.page});
  if(C.conv[e.data.event])gtag('event','conversion',{send_to:C.conv[e.data.event]});
});
parent.postMessage('analytics-ready',location.origin);
</script><script nonce="${nonce}" async src="https://www.googletagmanager.com/gtag/js?id=${ga || ads}"></script>`;
  const google = "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com https://www.googleadservices.com https://googleads.g.doubleclick.net";
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "origin",
      "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}' https://*.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net; connect-src ${google}; img-src ${google}; frame-src https://*.googletagmanager.com https://td.doubleclick.net; frame-ancestors 'self'; base-uri 'none'`,
    },
  });
}
