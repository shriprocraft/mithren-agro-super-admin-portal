// Display labels and colour tones for every status in the demo. Mock-only states say so in the label.
// Colour is never the only signal: StatusBadge always renders the text (and an icon per tone).
export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const META = {
  customer: { active: ["Active", "success"], restricted: ["Restricted", "danger"] },
  seller: { pending: ["Pending approval", "warning"], active: ["Active", "success"], rejected: ["Rejected", "danger"], suspended: ["Suspended", "danger"] },
  document: { not_reviewed: ["Not reviewed", "neutral"], reviewed_mock: ["Reviewed (mock)", "success"], issue_noted_mock: ["Issue noted (mock)", "warning"] },
  approval: { pending: ["Pending review", "warning"], approved: ["Approved", "success"], rejected: ["Rejected", "danger"] },
  listing: { listed: ["Listed", "success"], unlisted: ["Unlisted", "neutral"] },
  certification: { not_submitted: ["No certification submitted", "neutral"], submitted_not_reviewed: ["Certificate awaiting review", "warning"], reviewed_mock: ["Certificate reviewed (mock)", "info"] },
  report: { open: ["Open", "warning"], resolved: ["Resolved", "success"], dismissed: ["Dismissed", "neutral"], actioned: ["Actioned", "success"] },
  alert: { open: ["Open", "warning"], acknowledged: ["Acknowledged", "neutral"] },
  category: { active: ["Active", "success"], inactive: ["Inactive", "neutral"] },
  order: { placed: ["Placed", "info"], confirmed: ["Confirmed", "info"], out_for_delivery: ["Out for delivery", "info"], delivered: ["Delivered", "success"], cancelled: ["Cancelled", "neutral"] },
  fulfilment: { pending: ["Pending", "neutral"], packed: ["Packed", "info"], dispatched: ["Dispatched", "info"], delivered: ["Delivered", "success"], cancelled: ["Cancelled", "neutral"] },
  payment: { pending: ["Payment pending", "warning"], paid: ["Paid", "success"], failed: ["Payment failed", "danger"], partially_refunded: ["Partially refunded", "info"], refunded: ["Refunded", "info"] },
  attempt: { succeeded: ["Succeeded", "success"], failed: ["Failed", "danger"], pending: ["Pending", "warning"] },
  webhook: { received_mock: ["Received (mock)", "success"], not_received: ["Not received", "warning"] },
  reconciliation: { matched: ["Reconciled", "success"], unreconciled: ["Unreconciled", "warning"], pending: ["Pending", "warning"] },
  refund: { requested: ["Requested", "warning"], processed_demo: ["Processed (demo)", "success"] },
  dispute: { open: ["Dispute open", "danger"], resolved: ["Dispute resolved", "neutral"] },
  settlement: { paid_demo: ["Paid (demo)", "success"], failed: ["Failed", "danger"], processing_demo: ["Processing (demo)", "info"] },
  zone: { true: ["Serviceable", "success"], false: ["Not serviceable", "neutral"] },
  partner: { active: ["Active", "success"], inactive: ["Inactive", "neutral"] },
  schedule: { scheduled: ["Scheduled", "info"], running: ["Running", "success"], ended: ["Ended", "neutral"] },
  enabled: { true: ["Enabled", "success"], false: ["Disabled", "neutral"] },
  review: { published: ["Published", "success"], hidden: ["Hidden", "neutral"] },
  ticket: { open: ["Open", "warning"], in_progress: ["In progress", "info"], resolved: ["Resolved", "success"], closed: ["Closed", "neutral"] },
  priority: { low: ["Low", "neutral"], medium: ["Medium", "info"], high: ["High", "warning"], urgent: ["Urgent", "danger"] },
  policy: { draft: ["Draft", "warning"], published_demo: ["Published (demo)", "success"] },
  staff: { active: ["Active", "success"], inactive: ["Inactive", "neutral"] },
  role: { super_admin: ["Super Admin", "info"], admin: ["Admin", "neutral"] },
  // Investment administration. Proposed UI states, not finalized business rules.
  investorAccount: { active: ["Active", "success"], suspended: ["Suspended", "danger"] },
  application: { submitted: ["Submitted", "info"], under_review: ["Under review", "warning"], info_requested: ["Additional information required", "warning"], approved: ["Approved (manual review)", "success"], rejected: ["Rejected", "danger"] },
  project: { planning: ["Planning", "info"], active: ["Active (demo record)", "success"], on_hold: ["On hold", "warning"], archived: ["Archived", "neutral"] },
  plan: { active: ["Enabled", "success"], disabled: ["Disabled", "neutral"] },
  participation: { draft: ["Draft", "neutral"], submitted: ["Submitted", "info"], awaiting_review: ["Awaiting review", "warning"], approved: ["Approved", "success"], active: ["Active", "success"], completed: ["Completed", "neutral"], cancelled: ["Cancelled", "neutral"], rejected: ["Rejected", "danger"] },
  allocation: { proposed: ["Proposed (not approved)", "warning"], approved: ["Approved (demo)", "success"], rejected: ["Rejected", "danger"], withdrawn: ["Withdrawn", "neutral"] },
  transaction: {
    initiated: ["Initiated", "neutral"],
    pending: ["Pending", "warning"],
    successful: ["Successful (mock record, unverified)", "info"],
    failed: ["Failed", "danger"],
    under_verification: ["Under verification", "warning"],
    verified: ["Verified (simulated)", "success"],
    rejected: ["Rejected", "danger"],
    refunded: ["Refunded (simulated)", "neutral"],
    partially_refunded: ["Partially refunded (simulated)", "info"],
  },
  returnReview: { pending_review: ["Pending review", "warning"], reviewed: ["Reviewed", "success"], rejected: ["Rejected", "danger"] },
  payout: { requested: ["Requested", "warning"], approved_unpaid: ["Approved — not paid", "info"], rejected: ["Rejected", "danger"], paid_simulated: ["Paid (simulated)", "success"], failed: ["Failed", "danger"] },
  invDocument: { not_reviewed: ["Not reviewed", "neutral"], reviewed_manual: ["Reviewed (manual)", "success"], issue_noted: ["Issue noted", "warning"] },
  milestone: { planned: ["Planned", "neutral"], in_progress: ["In progress", "info"], done: ["Done", "success"] },
  rule: { needs_clarification: ["Needs clarification", "warning"], recorded: ["Recorded (approved)", "success"] },
  // Live Super Admin API states (marketplace pages).
  apiCustomer: { active: ["Active", "success"], restricted: ["Restricted", "danger"], suspended: ["Suspended", "danger"], closed: ["Closed", "neutral"] },
  apiSeller: { pending: ["Pending approval", "warning"], approved: ["Approved", "success"], rejected: ["Rejected", "danger"], suspended: ["Suspended", "danger"] },
  partnerAccess: { active: ["Active", "success"], suspended: ["Suspended", "danger"] },
  sellerDocument: { pending: ["Not reviewed", "warning"], verified: ["Verified", "success"], rejected: ["Rejected", "danger"] },
  organicClaim: { certified: ["Organic: certified", "success"], in_conversion: ["Organic: in conversion", "warning"], none: ["No organic claim", "neutral"] },
  apiOrder: {
    order_placed: ["Placed", "info"],
    order_confirmed: ["Confirmed", "info"],
    preparing: ["Preparing", "info"],
    ready_for_dispatch: ["Ready for dispatch", "info"],
    out_for_delivery: ["Out for delivery", "info"],
    delivered: ["Delivered", "success"],
    cancelled: ["Cancelled", "neutral"],
  },
  apiSellerOrder: { pending: ["Pending", "warning"], confirmed: ["Accepted", "info"], packed: ["Packed", "info"], shipped: ["Shipped", "info"], delivered: ["Delivered", "success"], cancelled: ["Cancelled", "neutral"] },
  apiPayment: { pending: ["Payment pending", "warning"], paid: ["Paid", "success"], failed: ["Payment failed", "danger"], refund_pending: ["Refund pending", "info"], refunded: ["Refunded", "info"], void: ["Void", "neutral"] },
  apiRefund: { requested: ["Requested", "warning"], processed: ["Processed", "success"] },
  apiEarning: { pending: ["In return window", "neutral"], eligible: ["Eligible", "info"], processing: ["In settlement", "info"], paid: ["Paid", "success"], reversed: ["Reversed", "danger"] },
  apiSettlement: { processing: ["Transfer in progress", "info"], paid: ["Paid", "success"], failed: ["Failed", "danger"] },
  apiPayoutRequest: { requested: ["Requested", "warning"], approved: ["Approved", "info"], rejected: ["Rejected", "danger"], paid: ["Paid", "success"] },
  apiPartner: { pending: ["Pending approval", "warning"], approved: ["Approved", "success"], rejected: ["Rejected", "danger"] },
  apiAvailability: { available: ["Available", "success"], unavailable: ["Unavailable", "neutral"] },
  apiDelivery: { assigned: ["Assigned", "info"], out_for_delivery: ["Out for delivery", "info"], delivered: ["Delivered", "success"], cancelled: ["Cancelled", "neutral"] },
  apiPolicy: { draft: ["Draft", "warning"], published: ["Published", "success"] },
  apiReport: { ok: ["Available", "success"], needs_clarification: ["Needs clarification", "warning"], not_available: ["Not available", "neutral"] },
} as const satisfies Record<string, Record<string, readonly [string, Tone]>>;

export type StatusDomain = keyof typeof META;

export function statusMeta(domain: StatusDomain, value: string | boolean): { label: string; tone: Tone } {
  const entry = (META[domain] as Record<string, readonly [string, Tone]>)[String(value)];
  return entry ? { label: entry[0], tone: entry[1] } : { label: String(value), tone: "neutral" };
}

/** Options for filter dropdowns of a status domain. */
export function statusOptions(domain: StatusDomain): { value: string; label: string }[] {
  return Object.entries(META[domain] as Record<string, readonly [string, Tone]>).map(([value, [label]]) => ({ value, label }));
}
