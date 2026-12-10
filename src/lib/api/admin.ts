/** Typed functions for every Super Admin API operation (Phases 1–3). Paths are relative to /api/v1/admin. */

import { api, downloadFromApi, getAll, request, type Query } from "./client";
import type {
  AdminSession,
  Announcement,
  AuditEvent,
  Banner,
  BannerInput,
  Campaign,
  CampaignInput,
  Category,
  CategoryInput,
  CommissionRule,
  CommissionRules,
  Contact,
  ContactInput,
  Content,
  Coupon,
  CouponInput,
  Customer,
  CustomerDetail,
  Dashboard,
  DeliveryPartner,
  DeliveryPartnerDetail,
  Earning,
  Faq,
  FeaturedProduct,
  HomepageSection,
  InventoryAlert,
  Order,
  OrderDetail,
  Page,
  Payment,
  PayoutRequest,
  Policy,
  Product,
  ProductDetail,
  Records,
  Refund,
  Report,
  ReportSummary,
  Review,
  Seller,
  SellerDetail,
  ApprovePrices,
  PartnerCreateInput,
  PartnerProfileInput,
  PartnerWithCredentials,
  ProvisionedPartner,
  ProvisionedPartnerDetail,
  DocumentLink,
  Settings,
  StorefrontText,
  Settlement,
  SettlementDetail,
  Slot,
  SlotInput,
  StaffMember,
  Ticket,
  TicketDetail,
  TicketPriority,
  TicketStatus,
  TrendPoint,
  Unsettled,
  Zone,
  ZoneInput,
} from "./types";

const id = encodeURIComponent;
export interface Range {
  from?: string;
  to?: string;
}

export const authApi = {
  login: (email: string, password: string) => request<AdminSession>("/auth/login", { method: "POST", body: { email, password }, quiet401: true }),
  me: () => request<AdminSession>("/auth/me", { quiet401: true }),
  logout: () => request<void>("/auth/logout", { method: "POST", quiet401: true }),
};

// ---------------------------------------------------------------- Phase 1

export const dashboardApi = {
  get: (range: Range) => api.get<Dashboard>("/dashboard", { ...range }),
  trend: (range: Range) => api.get<TrendPoint[]>("/dashboard/order-trend", { ...range }),
};

export const customersApi = {
  list: (query: Query = {}) => getAll<Customer>("/customers", query),
  get: (customerId: string) => api.get<CustomerDetail>(`/customers/${id(customerId)}`),
  restrict: (customerId: string, reason: string) => api.post<CustomerDetail>(`/customers/${id(customerId)}/restrict`, { reason }),
  lift: (customerId: string, note?: string) => api.post<CustomerDetail>(`/customers/${id(customerId)}/lift-restriction`, { note: note || null }),
};

export const sellersApi = {
  list: (query: Query = {}) => getAll<Seller>("/sellers", query),
  get: (sellerId: string) => api.get<SellerDetail>(`/sellers/${id(sellerId)}`),
  approve: (sellerId: string) => api.post<SellerDetail>(`/sellers/${id(sellerId)}/approve`),
  reject: (sellerId: string, reason: string) => api.post<SellerDetail>(`/sellers/${id(sellerId)}/reject`, { reason }),
  suspend: (sellerId: string, reason: string) => api.post<SellerDetail>(`/sellers/${id(sellerId)}/suspend`, { reason }),
  reinstate: (sellerId: string, note?: string) => api.post<SellerDetail>(`/sellers/${id(sellerId)}/reinstate`, { note: note || null }),
  /** Replaces the pincodes the seller delivers fruits and vegetables to. */
  setPincodes: (sellerId: string, pincodes: string[]) => api.put<SellerDetail>(`/sellers/${id(sellerId)}/pincodes`, { pincodes }),
  /** A link that opens one of the seller's documents: signed for a few minutes, so ask for a fresh one each time. */
  documentLink: (sellerId: string, documentId: string) => api.get<DocumentLink>(`/sellers/${id(sellerId)}/documents/${id(documentId)}/file`),
};

export const productsApi = {
  list: (query: Query = {}) => getAll<Product>("/products", query),
  get: (productId: string) => api.get<ProductDetail>(`/products/${id(productId)}`),
  /** With prices, they replace the seller's (which the API keeps for reference). */
  approve: (productId: string, prices?: ApprovePrices) => api.post<ProductDetail>(`/products/${id(productId)}/approve`, prices),
  reject: (productId: string, reason: string) => api.post<ProductDetail>(`/products/${id(productId)}/reject`, { reason }),
  unlist: (productId: string, reason: string) => api.post<ProductDetail>(`/products/${id(productId)}/unlist`, { reason }),
  relist: (productId: string) => api.post<ProductDetail>(`/products/${id(productId)}/relist`),
  inventoryAlerts: () => api.get<InventoryAlert[]>("/inventory-alerts"),
};

export const categoriesApi = {
  list: () => api.get<Category[]>("/categories"),
  create: (body: CategoryInput) => api.post<Category>("/categories", body),
  update: (categoryId: string, body: Partial<CategoryInput>) => api.patch<Category>(`/categories/${id(categoryId)}`, body),
  setStatus: (categoryId: string, status: "active" | "inactive") => api.post<Category>(`/categories/${id(categoryId)}/status`, { status }),
};

export interface AuditQuery extends Range {
  actor_id?: string;
  action?: string;
  target_type?: string;
  target_id?: string;
}

export const auditApi = {
  list: (query: AuditQuery = {}) => getAll<AuditEvent>("/audit-logs", { ...query }, 1000),
  exportCsv: (query: AuditQuery = {}) => downloadFromApi("/audit-logs/export.csv", { ...query }, "admin-audit-log.csv"),
};

// ---------------------------------------------------------------- Phase 2

export const ordersApi = {
  list: (query: Query = {}) => getAll<Order>("/orders", query),
  latest: (limit = 5) => api.get<Page<Order>>("/orders", { limit, offset: 0 }),
  get: (orderNumber: string) => api.get<OrderDetail>(`/orders/${id(orderNumber)}`),
  cancel: (orderNumber: string, reason: string) => api.post<OrderDetail>(`/orders/${id(orderNumber)}/cancel`, { reason }),
  payments: (query: Query = {}) => getAll<Payment>("/payments", query),
};

export const refundsApi = {
  list: (query: Query = {}) => getAll<Refund>("/refunds", query),
  create: (body: { order_number: string; seller_order_number?: string | null; amount_paise: number; reason: string }) => api.post<Refund>("/refunds", body),
  process: (refundId: string, reference: string) => api.post<Refund>(`/refunds/${id(refundId)}/process`, { reference }),
  reconcile: (refundId: string) => api.post<Refund>(`/refunds/${id(refundId)}/reconcile`),
};

export const reviewsApi = {
  list: (query: Query = {}) => getAll<Review>("/reviews", query),
  hide: (reviewId: string, reason: string) => api.post<Review>(`/reviews/${id(reviewId)}/hide`, { reason }),
  restore: (reviewId: string) => api.post<Review>(`/reviews/${id(reviewId)}/restore`),
  dismissReports: (reviewId: string) => api.post<Review>(`/reviews/${id(reviewId)}/dismiss-reports`),
};

export const supportApi = {
  list: (query: Query = {}) => getAll<Ticket>("/support/tickets", query),
  get: (ticketId: string) => api.get<TicketDetail>(`/support/tickets/${id(ticketId)}`),
  reply: (ticketId: string, body: string) => api.post<TicketDetail>(`/support/tickets/${id(ticketId)}/messages`, { body }),
  update: (ticketId: string, body: { status?: TicketStatus; priority?: TicketPriority; assignee_id?: string | null }) =>
    api.patch<TicketDetail>(`/support/tickets/${id(ticketId)}`, body),
};

export const staffApi = {
  list: () => api.get<StaffMember[]>("/staff"),
  changeRole: (staffId: string, role: "super_admin" | "admin") => api.patch<StaffMember>(`/staff/${id(staffId)}/role`, { role }),
};

export const settingsApi = {
  get: () => api.get<Settings>("/settings"),
  update: (body: { branding?: { marketplace_name: string; tagline: string }; contact?: ContactInput }) => api.patch<Settings>("/settings", body),
  toggle: (group: "payment_options" | "feature_toggles", optionId: string, enabled: boolean) =>
    api.patch<Settings>(`/settings/${group}/${id(optionId)}`, { enabled }),
};

export const reportsApi = {
  list: () => api.get<ReportSummary[]>("/reports"),
  get: (reportId: string, range: Range) => api.get<Report>(`/reports/${id(reportId)}`, { ...range }),
  exportCsv: (reportId: string, range: Range) => downloadFromApi(`/reports/${id(reportId)}.csv`, { ...range }, `mithren-${reportId}-report.csv`),
};

// ---------------------------------------------------------------- Phase 3

export const commissionsApi = {
  rules: () => api.get<CommissionRules>("/commissions/rules"),
  setRule: (category: string, rateBp: number, reason: string) =>
    api.put<CommissionRule>(`/commissions/rules/${id(category)}`, { rate_bp: rateBp, reason }),
  records: (query: Query = {}) => getAll<Earning>("/commissions/records", query),
};

export const settlementsApi = {
  list: (query: Query = {}) => getAll<Settlement>("/settlements", query),
  get: (settlementId: string) => api.get<SettlementDetail>(`/settlements/${id(settlementId)}`),
  unsettled: () => api.get<Unsettled[]>("/settlements/unsettled"),
  create: (sellerId: string, note?: string) => api.post<SettlementDetail>("/settlements", { seller_id: sellerId, note: note || null }),
  markPaid: (settlementId: string, reference: string) => api.post<SettlementDetail>(`/settlements/${id(settlementId)}/paid`, { reference }),
  payoutRequests: (query: Query = {}) => getAll<PayoutRequest>("/settlements/payout-requests", query),
  approveRequest: (requestId: string, note?: string) =>
    api.post<PayoutRequest>(`/settlements/payout-requests/${id(requestId)}/approve`, { note: note || null }),
  rejectRequest: (requestId: string, reason: string) => api.post<PayoutRequest>(`/settlements/payout-requests/${id(requestId)}/reject`, { reason }),
};

export const deliveryPartnersApi = {
  list: (query: Query = {}) => getAll<ProvisionedPartner>("/delivery-partners", query),
  get: (partnerId: string) => api.get<ProvisionedPartnerDetail>(`/delivery-partners/${id(partnerId)}`),
  create: (body: PartnerCreateInput) => api.post<PartnerWithCredentials>("/delivery-partners", body),
  update: (partnerId: string, body: PartnerProfileInput) => api.patch<ProvisionedPartnerDetail>(`/delivery-partners/${id(partnerId)}`, body),
  setAccess: (partnerId: string, status: "active" | "suspended", reason?: string) =>
    api.patch<ProvisionedPartnerDetail>(`/delivery-partners/${id(partnerId)}`, { account_status: status, reason: reason || null }),
  /** Without a password, the API generates a strong one. */
  resetPassword: (partnerId: string, password?: string) =>
    api.post<PartnerWithCredentials>(`/delivery-partners/${id(partnerId)}/reset-password`, password ? { password } : {}),
};

export const deliveryApi = {
  partners: (query: Query = {}) => getAll<DeliveryPartner>("/delivery/partners", query),
  partner: (partnerId: string) => api.get<DeliveryPartnerDetail>(`/delivery/partners/${id(partnerId)}`),
  approvePartner: (partnerId: string, note?: string) => api.post<DeliveryPartnerDetail>(`/delivery/partners/${id(partnerId)}/approve`, { note: note || null }),
  rejectPartner: (partnerId: string, reason: string) => api.post<DeliveryPartnerDetail>(`/delivery/partners/${id(partnerId)}/reject`, { reason }),
  setPartnerZones: (partnerId: string, zoneIds: string[]) => api.put<DeliveryPartnerDetail>(`/delivery/partners/${id(partnerId)}/zones`, { zone_ids: zoneIds }),
  zones: () => api.get<Records<Zone>>("/delivery/zones"),
  createZone: (body: ZoneInput) => api.post<Zone>("/delivery/zones", body),
  updateZone: (zoneId: string, body: Partial<Omit<ZoneInput, "serviceable">>) => api.patch<Zone>(`/delivery/zones/${id(zoneId)}`, body),
  setServiceable: (zoneId: string, serviceable: boolean) => api.post<Zone>(`/delivery/zones/${id(zoneId)}/serviceable`, { serviceable }),
  slots: (zoneId?: string) => api.get<Records<Slot>>("/delivery/slots", { zone_id: zoneId }),
  createSlot: (body: SlotInput) => api.post<Slot>("/delivery/slots", body),
  updateSlot: (slotId: string, body: { label?: string; capacity?: number; enabled?: boolean }) => api.patch<Slot>(`/delivery/slots/${id(slotId)}`, body),
};

export type PromotionKind = "coupons" | "campaigns" | "banners";

export const promotionsApi = {
  coupons: () => api.get<Records<Coupon>>("/promotions/coupons"),
  createCoupon: (body: CouponInput) => api.post<Coupon>("/promotions/coupons", body),
  updateCoupon: (couponId: string, body: Partial<Omit<CouponInput, "enabled">>) => api.patch<Coupon>(`/promotions/coupons/${id(couponId)}`, body),
  campaigns: () => api.get<Records<Campaign>>("/promotions/campaigns"),
  createCampaign: (body: CampaignInput) => api.post<Campaign>("/promotions/campaigns", body),
  updateCampaign: (campaignId: string, body: Partial<Omit<CampaignInput, "enabled">>) => api.patch<Campaign>(`/promotions/campaigns/${id(campaignId)}`, body),
  banners: () => api.get<Records<Banner>>("/promotions/banners"),
  createBanner: (body: BannerInput) => api.post<Banner>("/promotions/banners", body),
  updateBanner: (bannerId: string, body: Partial<Omit<BannerInput, "enabled">>) => api.patch<Banner>(`/promotions/banners/${id(bannerId)}`, body),
  setEnabled: (kind: PromotionKind, itemId: string, enabled: boolean) => api.post<Coupon | Campaign | Banner>(`/promotions/${kind}/${id(itemId)}/enabled`, { enabled }),
  featured: () => api.get<Records<FeaturedProduct>>("/promotions/featured"),
  feature: (productId: string) => api.put<Records<FeaturedProduct>>(`/promotions/featured/${id(productId)}`),
  unfeature: (productId: string) => api.delete<Records<FeaturedProduct>>(`/promotions/featured/${id(productId)}`),
};

export const contentApi = {
  get: () => api.get<Content>("/content"),
  createSection: (body: { title: string; description?: string; enabled?: boolean }) => api.post<HomepageSection>("/content/homepage-sections", body),
  updateSection: (sectionId: string, body: { title?: string; description?: string; enabled?: boolean }) =>
    api.patch<HomepageSection>(`/content/homepage-sections/${id(sectionId)}`, body),
  moveSection: (sectionId: string, direction: "up" | "down") => api.post<HomepageSection[]>(`/content/homepage-sections/${id(sectionId)}/move`, { direction }),
  savePolicy: (slug: string, body: { title: string; body: string; publish: boolean }) => api.put<Policy>(`/content/policies/${id(slug)}`, body),
  createFaq: (body: { question: string; answer: string }) => api.post<Faq>("/content/faqs", body),
  updateFaq: (faqId: string, body: { question?: string; answer?: string }) => api.patch<Faq>(`/content/faqs/${id(faqId)}`, body),
  deleteFaq: (faqId: string) => api.delete<void>(`/content/faqs/${id(faqId)}`),
  moveFaq: (faqId: string, direction: "up" | "down") => api.post<Faq[]>(`/content/faqs/${id(faqId)}/move`, { direction }),
  saveStorefrontText: (body: StorefrontText) => api.put<StorefrontText>("/content/storefront-text", body),
  saveContact: (body: ContactInput) => api.put<Contact>("/content/contact", body),
  createAnnouncement: (body: Omit<Announcement, "id">) => api.post<Announcement>("/content/announcements", body),
  updateAnnouncement: (announcementId: string, body: Partial<Omit<Announcement, "id">>) => api.patch<Announcement>(`/content/announcements/${id(announcementId)}`, body),
};
