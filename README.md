# ClearVINCode

Independent Next.js application: customer site (English at `/`, Romanian at `/ro`), API, SQLite database and administrator dashboard (`/admin`). It does not connect to any earlier website or database.

## Run it

Needs Node 22.13 or later.

```bash
npm ci
```
```bash
ADMIN_PASSWORD='at-least-12-characters' npm run admin:create -- you@example.com
```
```bash
npm run build && npm start
```

Open http://localhost:3000 and http://localhost:3000/admin. Settings are described in `.env.example`; copy it to `.env.local` for the app. (`admin:create` reads only shell variables, so pass `DATA_DIR` there too if you change it.)

## How an order moves

`review` ⇄ `info_needed` → `approved` → `payment_review` → `paid` → `investigating` → `correcting` → `completed` (or `declined` before payment).

- Approval needs one proof of the error, one ownership document, three confirmed checks and a written evidence basis.
- A transaction ID never confirms a payment. An administrator does.
- Paid stages move one at a time. Completion needs an uploaded report.
- Every action is recorded in the order's activity log.

## Payments

Test mode is the default: no wallet address is ever shown and real transaction hashes are refused. Real payments need `PAYMENT_MODE=live`, `PAYMENT_LIVE_APPROVED=yes` and a wallet address per currency. Live exchange rates come from Kraken's public ticker. Send one small real transfer per currency before opening to customers.

## Analytics

Set the Google IDs before building. Tags run only after consent, inside `/analytics-frame`, an empty page that receives event names and a cleaned address. Never add a tag or Tag Manager to the pages themselves: the security policy blocks it on purpose.

Events: `page_view`, `request_started`, `request_submitted`, `payment_submitted` (live payments only), `contact_click`.

## Tests

```bash
npm test
```
`tests/e2e.mjs` runs the whole journey in a browser and `tests/analytics.e2e.mjs` proves no VIN, email or order number reaches Google. Both need Playwright and a running server; see the first lines of each file. Use a throwaway `DATA_DIR`.

## Hosting

Run one instance on a server with a persistent disk: `DATA_DIR` holds the database, the uploaded documents and the link secret. Back it up. Serverless hosting without a disk will lose orders.

Installation on a server, updates and backups: see [deploy/README.md](deploy/README.md).
