/**
 * Response and request shapes of the Super Admin API (/api/v1/admin, Phases 1–3), mirroring the backend's
 * Pydantic schemas (app/schemas/admin.py and admin_commerce.py). Money is integer paise, rates are basis
 * points, times are ISO-8601 UTC strings, dates are IST calendar days (YYYY-MM-DD).
 *
 * A figure whose rule isn't agreed comes back as `Unclear` ({status: "needs_clarification" | "not_available",
 * reason}) instead of a number; the UI shows it as such and never computes a replacement.
 */

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/** A list of records that checkout and the storefront don't use yet. */
export interface Records<T> {
  items: T[];
  enforced: false;
}

export interface Unclear {
  status: "needs_clarification" | "not_available";
  reason: string;
}

export interface PersonRef {
  id: string;
  name: string | null;
}

// ---------------------------------------------------------------- auth

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface AdminSession {
  admin: AdminUser;
  /** Sent back as X-CSRF-Token on every POST, PATCH, PUT and DELETE. */
  csrf_token: string;
}

// ---------------------------------------------------------------- dashboard

export interface ValueMetric {
  status: "value";
  value: number;
  detail: string | null;
}

export interface Dashboard {
  range_from: string;
  range_to: string;
  total_orders: ValueMetric;
  gmv: Unclear;
  net_sales: Unclear;
  platform_commission: Unclear;
  refunds: { processed_paise: number; processed_count: number; requested_count: number };
  active_customers: ValueMetric;
  active_sellers: ValueMetric;
  pending_seller_approvals: number;
  pending_product_approvals: number;
  low_stock_alerts: number;
  delivery: { delivered: number; in_progress: number; cancelled: number; total: number };
}

export interface TrendPoint {
  day: string;
  orders: number;
  /** Sum of order totals that day. Not GMV. */
  value_paise: number;
}

// ---------------------------------------------------------------- customers

export type CustomerStatus = "active" | "restricted" | "suspended" | "closed";

export interface Customer {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  joined_at: string;
  status: CustomerStatus;
  order_count: number;
  restriction: { reason: string; restricted_at: string; restricted_by: string | null } | null;
}

export interface CustomerDetail extends Customer {
  address_count: number;
  recent_orders: { order_number: string; status: string; payment_status: string; total_paise: number; placed_at: string }[];
}

// ---------------------------------------------------------------- sellers

export type SellerStatus = "pending" | "approved" | "rejected" | "suspended";

export interface Seller {
  id: string;
  shop_name: string | null;
  owner_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  status: SellerStatus;
  status_changed_at: string;
  applied_at: string;
  product_count: number;
  account_active: boolean;
}

/** A seller verification document (PAN, GST, FSSAI, organic certificate…). The file opens through a short-lived link. */
export interface SellerDocument {
  id: string;
  doc_type: string;
  label: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  doc_number: string | null;
  expires_on: string | null;
  status: "pending" | "verified" | "rejected" | string;
  review_note: string | null;
  reviewed_at: string | null;
  uploaded_at: string | null;
  /** Set when a newer upload of the same type replaced this one. */
  replaced_at: string | null;
  storage: "cloudinary" | "local" | string;
}

export interface DocumentLink {
  url: string;
  expires_in: number | null;
  content_type: string;
  file_name: string;
}

/** Everything the seller submitted, unmasked. */
export interface SellerDetail extends Seller {
  address_line1: string | null;
  pincode: string | null;
  pan_number: string | null;
  gstin: string | null;
  bank_account_holder: string | null;
  bank_ifsc: string | null;
  bank_account_last4: string | null;
  /** The Seller App keeps only the last four digits unless account-number encryption is set up. */
  bank_account_number_stored: boolean;
  rejection_reason: string | null;
  suspension_reason: string | null;
  history: { from_status: string; to_status: string; at: string; by: string | null; note: string | null }[];
  shop_description: string | null;
  pickup_address: string | null;
  pickup_pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  account: { full_name: string; email: string; phone: string; created_at: string | null; last_login_at: string | null } | null;
  /** The Seller App registration wizard's answers, exactly as saved (camelCase keys). */
  registration: { step: number; answers: Record<string, unknown>; started_at: string | null; updated_at: string | null } | null;
  categories: { slug: string; name: string | null; chosen_at: string | null }[];
  documents: SellerDocument[];
  /** Whether the API can open documents kept in Cloudinary (it needs the Seller App's Cloudinary settings). */
  documents_viewable: boolean;
  /** Pincodes the seller delivers fruits and vegetables to (set here), and 6-digit pincodes found in their registration. */
  serviceable_pincodes: string[];
  suggested_pincodes: string[];
}

// ---------------------------------------------------------------- products

export type ApprovalStatus = "pending" | "approved" | "rejected";
export type ListingStatus = "listed" | "unlisted";

export interface ProductSeller {
  id: string;
  shop_name: string | null;
  status: string;
}

export interface Product {
  id: string;
  title: string;
  category: string;
  catalog_category: { id: string; slug: string; name: string } | null;
  seller: ProductSeller;
  price_paise: number;
  stock: number;
  variant_count: number;
  image: string | null;
  is_active: boolean;
  approval_status: ApprovalStatus;
  listing_status: ListingStatus;
  /** The Seller Portal's own listing state: it must also allow the product. */
  seller_listed: boolean;
  submitted_at: string;
  reviewed_at: string | null;
}

export interface ProductVariant {
  id: string;
  label: string;
  sku: string;
  price_paise: number;
  mrp_paise: number | null;
  stock: number;
  /** The seller's own price and MRP, when an administrator set different ones. */
  seller_price_paise: number | null;
  seller_mrp_paise: number | null;
  size: string | null;
  pack_size: string | null;
  unit: string | null;
}

export interface ProductSellerDetail {
  id: string;
  shop_name: string | null;
  owner_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  status: string;
  registration_number: string | null;
  claims_organic: boolean | null;
  organic_cert_body: string | null;
  organic_cert_number: string | null;
  organic_cert_issued: string | null;
  organic_cert_expires: string | null;
}

export interface ProductDetail extends Product {
  description: string | null;
  images: string[];
  variants: ProductVariant[];
  rejection_reason: string | null;
  moderation_note: string | null;
  reviewed_by: string | null;
  seller_portal: Record<string, unknown>;
  /** Every listing detail the seller entered (products.portal_meta), as saved. */
  listing_details: Record<string, unknown>;
  organic_claim: string | null;
  certificate_id: string | null;
  seller_detail: ProductSellerDetail | null;
  /** The seller's organic and compliance documents. */
  documents: SellerDocument[];
  documents_viewable: boolean;
  updated_at: string | null;
  /** A product without options: its MRP, and the seller's own price and MRP when an administrator changed them. */
  mrp_paise: number | null;
  seller_price_paise: number | null;
  seller_mrp_paise: number | null;
  admin_priced_at: string | null;
}

/** Final prices set on approval: the product's (no options) or one entry per option to change. */
export type ApprovePrices =
  | { price_paise: number; mrp_paise: number | null }
  | { variants: { id: string; price_paise: number; mrp_paise: number | null }[] };

export interface InventoryAlert {
  product_id: string;
  variant_id: string | null;
  title: string;
  variant_label: string | null;
  seller: ProductSeller;
  stock: number;
  threshold: number;
}

// ---------------------------------------------------------------- categories

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  image_src: string;
  image_alt: string;
  position: number;
  status: "active" | "inactive";
  created_at: string;
  linked_products: number;
  linked_bundles: number;
}

export interface CategoryInput {
  name: string;
  description?: string;
  image_src?: string | null;
  image_alt?: string | null;
}

// ---------------------------------------------------------------- audit log

export interface AuditEvent {
  id: string;
  at: string;
  actor_id: string;
  actor_name: string;
  action: string;
  target_type: string;
  target_id: string;
  summary: string;
  note: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

// ---------------------------------------------------------------- orders, payments, refunds

export interface Refund {
  id: string;
  order_number: string;
  seller_order_number: string | null;
  amount_paise: number;
  reason: string;
  status: "requested" | "processed";
  reference: string | null;
  requested_at: string;
  requested_by: string | null;
  processed_at: string | null;
  processed_by: string | null;
  reconciliation: "pending" | "matched";
  reconciled_at: string | null;
}

export type OrderStatus = "order_placed" | "order_confirmed" | "preparing" | "ready_for_dispatch" | "out_for_delivery" | "delivered" | "cancelled";
export type PaymentStatus = "pending" | "paid" | "failed" | "refund_pending" | "refunded" | "void";

export interface Order {
  order_number: string;
  placed_at: string;
  customer_id: string;
  customer_name: string | null;
  status: string;
  payment_method: string;
  payment_status: string;
  total_paise: number;
  item_count: number;
  seller_order_count: number;
  cancelled_by: string | null;
}

export interface OrderDetail extends Order {
  subtotal_paise: number;
  charges_paise: number;
  delivery: { name: string | null; mobile: string | null; city: string; state: string; pincode: string };
  lines: { kind: string; product_id: string | null; name: string; unit: string; quantity: number; unit_price_paise: number; line_total_paise: number }[];
  seller_orders: { order_number: string; seller_id: string; shop_name: string | null; status: string; item_count: number; subtotal_paise: number; cancel_reason: string | null }[];
  events: { status: string; actor: string; note: string | null; at: string }[];
  cancellable: boolean;
  cancelled_at: string | null;
  cancel_reason: string | null;
  refunds: Refund[];
}

export interface Payment {
  order_number: string;
  placed_at: string;
  customer_name: string | null;
  method: string;
  payment_status: string;
  amount_paise: number;
  refund_requested_paise: number;
  refund_processed_paise: number;
}

// ---------------------------------------------------------------- reviews

export interface Review {
  id: string;
  product: { id: string; title: string };
  seller: ProductSeller;
  customer_name: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: "published" | "hidden";
  created_at: string;
  seller_reply: string | null;
  report: { reported_at: string; reason: string; note: string | null; open: boolean } | null;
  hidden_reason: string | null;
  moderated_at: string | null;
  moderated_by: string | null;
}

// ---------------------------------------------------------------- support

export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";
export type TicketPriority = "low" | "medium" | "high" | "urgent";

export interface Ticket {
  id: string;
  subject: string;
  requester: PersonRef & { type: "customer" | "seller" };
  order_number: string | null;
  status: TicketStatus;
  priority: TicketPriority;
  assignee: PersonRef | null;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface TicketDetail extends Ticket {
  messages: { id: string; author: "requester" | "staff"; author_name: string; body: string; at: string }[];
  history: { at: string; actor: string; summary: string }[];
}

// ---------------------------------------------------------------- staff and settings

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: "super_admin" | "admin" | null;
  status: string;
  last_login_at: string | null;
  created_at: string;
  is_you: boolean;
}

export interface Contact {
  support_email: string | null;
  support_phone: string | null;
  address: string | null;
  hours: string | null;
  /** WhatsApp number with country code, digits only (919876543210); null: no WhatsApp button. */
  whatsapp?: string | null;
}

export interface SettingOption {
  id: string;
  label: string;
  enabled: boolean;
  description: string | null;
}

export interface Settings {
  branding: { marketplace_name: string; tagline: string };
  currency: "INR";
  timezone: "Asia/Kolkata";
  contact: Contact;
  payment_options: SettingOption[];
  feature_toggles: SettingOption[];
  versions: Record<string, number>;
  enforced: false;
}

export interface ContactInput {
  support_email: string;
  support_phone: string;
  address?: string | null;
  hours?: string | null;
  whatsapp?: string | null;
}

// ---------------------------------------------------------------- reports

export interface ReportSummary {
  id: string;
  title: string;
  status: "ok" | "needs_clarification" | "not_available";
  reason: string | null;
}

export interface Report extends ReportSummary {
  range_from: string;
  range_to: string;
  columns: { key: string; label: string; money: boolean }[];
  rows: Record<string, string | number | null>[];
}

// ================================================================ Phase 3

export interface CommissionRule {
  id: string;
  category: string;
  rate_bp: number;
  updated_at: string;
}

export interface CommissionRules {
  items: CommissionRule[];
  default_rate: Unclear;
  applied_by: "seller_app";
}

export type EarningState = "pending" | "eligible" | "processing" | "paid" | "reversed";

export interface Earning {
  id: string;
  seller: PersonRef;
  seller_order_id: string;
  order_number: string;
  delivered_at: string;
  gross_paise: number;
  discount_paise: number;
  commission_rate_bp: number;
  commission_paise: number;
  delivery_adjustment_paise: number;
  refund_paise: number;
  hold_paise: number;
  net_paise: number;
  state: EarningState;
  settlement_number: string | null;
}

export interface Settlement {
  id: string;
  number: string;
  seller: PersonRef;
  period_start: string;
  period_end: string;
  amount_paise: number;
  state: "processing" | "paid" | "failed";
  method: string;
  reference: string | null;
  initiated_at: string;
  paid_at: string | null;
  failure_reason: string | null;
  earnings_count: number;
}

export interface SettlementDetail extends Settlement {
  earnings: Earning[];
  failure_handling: Unclear;
}

export interface Unsettled {
  seller: PersonRef;
  eligible_count: number;
  eligible_net_paise: number;
  pending_count: number;
  pending_net_paise: number;
  open_payout_requests_paise: number;
}

export interface PayoutRequest {
  id: string;
  number: string;
  seller: PersonRef;
  amount_paise: number;
  state: "requested" | "approved" | "rejected" | "paid";
  note: string | null;
  requested_at: string;
}

export interface ZoneRef {
  id: string;
  name: string;
}

export interface DeliveryPartner {
  id: string;
  user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  vehicle_type: string | null;
  vehicle_number: string | null;
  driving_license: string | null;
  bank_account: string | null;
  ifsc_code: string | null;
  identity: string | null;
  approval_status: "pending" | "approved" | "rejected";
  availability_status: "available" | "unavailable";
  zones: ZoneRef[];
  active_deliveries: number;
  delivered_count: number;
  created_at: string;
  last_login_at: string | null;
}

export interface DeliveryPartnerDetail extends DeliveryPartner {
  assignments: { seller_order_number: string; customer_order_number: string | null; delivery_status: string; assigned_at: string | null; delivered_at: string | null; pincode: string }[];
  approval_enforced: false;
}

// ---------------------------------------------------------------- delivery partner provisioning

export type PartnerAccountStatus = "active" | "suspended";
export type VehicleType = "bike" | "scooter" | "ev";

/** A delivery partner created and managed by the Super Admin (unmasked). */
export interface ProvisionedPartner {
  id: string;
  full_name: string;
  /** The login ID: an Indian mobile number in +91 form. */
  phone: string;
  email: string | null;
  vehicle_type: VehicleType | null;
  vehicle_number: string | null;
  account_status: PartnerAccountStatus;
  approval_status: "pending" | "approved" | "rejected";
  availability_status: "available" | "unavailable";
  pincodes: string[];
  active_orders: number;
  delivered_orders: number;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  /** False for partners who registered through the Delivery app before sign-up closed. */
  provisioned_by_admin: boolean;
}

export interface ProvisionedPartnerDetail extends ProvisionedPartner {
  driving_license_number: string | null;
  bank_account_last4: string | null;
  ifsc_code: string | null;
  identity_type: string | null;
  identity_last4: string | null;
  offline_id_note: string | null;
  created_by: string | null;
  account_status_changed_at: string | null;
  password_changed_at: string | null;
  locked_until: string | null;
  assignments: { seller_order_number: string; customer_order_number: string | null; delivery_status: string; assigned_at: string | null; delivered_at: string | null; pincode: string }[];
}

/** Shown once after creating a partner or resetting their password. The same details are emailed to the partner. */
export interface PartnerCredentials {
  /** The partner's email: their Delivery Portal login ID. */
  login_id: string;
  password: string;
  portal_url: string | null;
  email_delivery_status: "sent" | "failed";
  email_delivery_error: "not_configured" | "send_failed" | null;
}

export interface PartnerWithCredentials {
  partner: ProvisionedPartnerDetail;
  credentials: PartnerCredentials;
}

export interface PartnerProfileInput {
  full_name?: string;
  phone?: string;
  email?: string | null;
  vehicle_type?: VehicleType | null;
  vehicle_number?: string | null;
  driving_license_number?: string | null;
  offline_id_note?: string | null;
  pincodes?: string[];
}

export interface PartnerCreateInput extends PartnerProfileInput {
  full_name: string;
  phone: string;
  /** Required: the Delivery Portal login ID. */
  email: string;
  pincodes: string[];
  /** Leave out to have a strong password generated. */
  password?: string;
}

export interface Zone {
  id: string;
  name: string;
  pincodes: string[];
  fee_paise: number;
  min_order_paise: number;
  serviceable: boolean;
  slot_count: number;
  partner_count: number;
  updated_at: string;
}

export interface ZoneInput {
  name: string;
  pincodes: string[];
  fee_paise: number;
  min_order_paise: number;
  serviceable?: boolean;
}

export interface Slot {
  id: string;
  zone: ZoneRef;
  label: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  booked: Unclear;
  enabled: boolean;
}

export interface SlotInput {
  zone_id: string;
  label: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  enabled?: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: "percentage" | "flat";
  discount_value: number;
  starts_at: string;
  ends_at: string;
  usage_limit: number | null;
  used_count: number;
  enabled: boolean;
  updated_at: string;
}

export type CouponInput = Omit<Coupon, "id" | "used_count" | "updated_at">;

export interface Campaign {
  id: string;
  name: string;
  kind: "discount" | "seasonal";
  description: string;
  starts_at: string;
  ends_at: string;
  product_ids: string[];
  enabled: boolean;
  updated_at: string;
}

export type CampaignInput = Omit<Campaign, "id" | "updated_at">;

export interface Banner {
  id: string;
  title: string;
  image_src: string;
  image_alt: string;
  link_href: string | null;
  starts_at: string;
  ends_at: string;
  enabled: boolean;
  updated_at: string;
}

export type BannerInput = Omit<Banner, "id" | "updated_at">;

export interface FeaturedProduct {
  product_id: string;
  name: string;
  seller: PersonRef;
  added_at: string;
  listed: boolean;
}

export interface HomepageSection {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
  position: number;
}

export interface Policy {
  slug: string;
  title: string;
  body: string;
  state: "draft" | "published";
  version: number;
  updated_at: string;
  updated_by: string | null;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  position: number;
}

export interface Announcement {
  id: string;
  message: string;
  starts_at: string;
  ends_at: string;
  enabled: boolean;
}

/** Short storefront texts; null: the Customer App shows its built-in text. */
export interface StorefrontText {
  announcement_bar: string | null;
  footer_about: string | null;
  support_intro: string | null;
  contact_intro: string | null;
}

export interface Content {
  homepage_sections: HomepageSection[];
  policies: Policy[];
  faqs: Faq[];
  announcements: Announcement[];
  contact: Contact;
  storefront_text: StorefrontText;
  enforced: false;
}
