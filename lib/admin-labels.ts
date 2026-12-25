import type { Status } from "./orders.ts";
export const STATUS: Record<Status, string> = {
  review: "Eligibility review", info_needed: "Waiting for customer", declined: "Declined", approved: "Awaiting payment", payment_review: "Payment to verify",
  paid: "Payment confirmed", investigating: "Investigating", correcting: "Corrections in progress", completed: "Completed",
};
/** Statuses where the next move is the team's. */
export const TEAM_TURN: Status[] = ["review", "payment_review", "paid", "investigating", "correcting"];
export const ADMIN_ERRORS: Record<string, string> = {
  login: "Wrong email or password.", rate_limit: "Too many attempts. Wait 15 minutes.", changed: "The order changed since this page was loaded. Check its current state and try again.",
  checks: "Confirm all three eligibility checks.", basis: "Write the evidence basis in at least 20 characters.", price: "The price must be at least €250.",
  docs: "The order needs at least one proof of the error and one ownership document before approval.", platforms: "Keep at least one platform.",
  note: "Write a note for the customer (at least 5 characters).", verify: "Confirm that you verified the transfer yourself.", report: "Upload the final report before completing the service.",
  report_file: "Choose a PDF to upload.", files: "File not accepted. Reports must be PDF, up to 5 files of 10 MB each.", message: "Write a message.", server: "Something went wrong. Nothing was changed.",
};
