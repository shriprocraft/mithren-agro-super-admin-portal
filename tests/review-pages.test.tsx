import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/admin/toast";
import { ProductReviewView } from "@/components/products/product-review";
import { SellerReviewView } from "@/components/sellers/seller-review";
import type { ProductDetail, SellerDetail, SellerDocument } from "@/lib/api/types";

const search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => search,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const api = vi.hoisted(() => ({
  sellerGet: vi.fn(),
  productGet: vi.fn(),
  documentLink: vi.fn(),
  productApprove: vi.fn(),
  setPincodes: vi.fn(),
}));
vi.mock("@/lib/api/admin", () => ({
  sellersApi: { get: api.sellerGet, documentLink: api.documentLink, approve: vi.fn(), reject: vi.fn(), suspend: vi.fn(), reinstate: vi.fn(), setPincodes: api.setPincodes },
  productsApi: { get: api.productGet, approve: api.productApprove, reject: vi.fn(), unlist: vi.fn(), relist: vi.fn() },
}));

const doc = (over: Partial<SellerDocument> = {}): SellerDocument => ({
  id: "d1", doc_type: "pan", label: "PAN card", file_name: "pan.jpg", content_type: "image/jpeg", size_bytes: 20480,
  doc_number: null, expires_on: null, status: "pending", review_note: null, reviewed_at: null, uploaded_at: "2026-11-20T10:00:00Z",
  replaced_at: null, storage: "cloudinary", ...over,
});

const seller: SellerDetail = {
  id: "s1", shop_name: "Hill Farm", owner_name: "Ravi Kumar", email: "ravi@example.com", phone: "+919876543210", city: "Ooty", state: "Tamil Nadu",
  status: "pending", status_changed_at: "2026-11-20T10:00:00Z", applied_at: "2026-11-20T10:00:00Z", product_count: 0, account_active: true,
  address_line1: "12 Main Road", pincode: "643001", pan_number: "ABCDE1234F", gstin: "33ABCDE1234F1Z5", bank_account_holder: "Ravi Kumar",
  bank_ifsc: "SBIN0001234", bank_account_last4: "4321", bank_account_number_stored: false, rejection_reason: null, suspension_reason: null,
  history: [], shop_description: null, pickup_address: null, pickup_pincode: null, latitude: null, longitude: null,
  account: { full_name: "Ravi Kumar", email: "ravi.login@example.com", phone: "+919000000001", created_at: null, last_login_at: null },
  registration: { step: 8, answers: { businessType: "Farmer", altPhone: "", certBody: "PGS-India", favouriteCrop: "Carrots" }, started_at: null, updated_at: null },
  categories: [{ slug: "vegetables", name: "Vegetables", chosen_at: null }],
  documents: [doc(), doc({ id: "d2", doc_type: "gst", label: "GST certificate", file_name: "gst.pdf", content_type: "application/pdf", storage: "local" })],
  documents_viewable: false,
  serviceable_pincodes: [],
  suggested_pincodes: ["643001"],
};

function renderIn(node: React.ReactNode) {
  return render(<ToastProvider>{node}</ToastProvider>);
}

describe("seller review page", () => {
  beforeEach(() => {
    api.sellerGet.mockResolvedValue(seller);
    api.documentLink.mockResolvedValue({ url: "/api/v1/admin/sellers/s1/documents/d2/content", expires_in: null, content_type: "application/pdf", file_name: "gst.pdf" });
  });

  it("shows every value unmasked, says Not provided for gaps, and lists leftover answers", async () => {
    renderIn(<SellerReviewView sellerId="s1" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Hill Farm" })).toBeInTheDocument();
    for (const value of ["ABCDE1234F", "33ABCDE1234F1Z5", "SBIN0001234", "ravi@example.com", "+919876543210", "ravi.login@example.com"]) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.queryByText(/\*\*\*|••••/)).toBeNull();
    const contact = document.getElementById("contact")!;
    expect(within(contact).getAllByText("Not provided").length).toBeGreaterThan(0); // alternate phone was blank
    const other = document.getElementById("answers")!;
    expect(within(other).getByText("Favourite crop")).toBeInTheDocument();
    expect(within(other).queryByText("Business type")).toBeNull(); // already shown above
    expect(screen.getByRole("link", { name: "Back to sellers" })).toHaveAttribute("href", "/admin/sellers");
    expect(screen.getAllByRole("button", { name: "Approve" }).length).toBe(2); // header and Decision section
    // Fruit and vegetable pincode: none yet, with the registration's pincode offered in one click.
    expect(screen.getByText("No pincode yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use 643001" })).toBeInTheDocument();
  });

  it("previews documents it can open and explains the ones it can't", async () => {
    renderIn(<SellerReviewView sellerId="s1" />);
    const documents = await screen.findByRole("heading", { name: "Uploaded verification documents" });
    const section = documents.closest("section")!;
    expect(within(section).getByText("Previews unavailable on this server")).toBeInTheDocument();
    expect(await within(section).findByTitle("GST certificate (gst.pdf)")).toHaveAttribute("src", expect.stringContaining("/api/v1/admin/sellers/s1/documents/d2/content"));
    expect(api.documentLink).toHaveBeenCalledWith("s1", "d2");
    expect(api.documentLink).not.toHaveBeenCalledWith("s1", "d1"); // Cloudinary file, no settings
  });
});

const product: ProductDetail = {
  id: "p1", title: "Organic Carrots", category: "Vegetables", catalog_category: { id: "c1", slug: "vegetables", name: "Vegetables" },
  seller: { id: "s1", shop_name: "Hill Farm", status: "approved" }, price_paise: 4000, stock: 30, variant_count: 1, image: null, is_active: true,
  approval_status: "pending", listing_status: "listed", seller_listed: true, submitted_at: "2026-11-20T10:00:00Z", reviewed_at: null,
  description: "Fresh", images: ["https://res.cloudinary.com/demo/a.jpg", "https://res.cloudinary.com/demo/b.jpg"],
  variants: [{ id: "v1", label: "500 g", sku: "CAR-500", price_paise: 4000, mrp_paise: 5000, stock: 30, size: null, pack_size: "500", unit: "g", seller_price_paise: null, seller_mrp_paise: null }],
  rejection_reason: null, moderation_note: null, reviewed_by: null, seller_portal: {},
  listing_details: { organic_claim: "certified", certificate_id: "PGS-999", origin: "Ooty", packed_by: "Ravi" },
  organic_claim: "certified", certificate_id: "PGS-999",
  seller_detail: { id: "s1", shop_name: "Hill Farm", owner_name: "Ravi Kumar", email: "ravi@example.com", phone: "+919876543210", city: "Ooty", state: "Tamil Nadu",
    status: "approved", registration_number: null, claims_organic: true, organic_cert_body: "PGS-India", organic_cert_number: "PGS-123", organic_cert_issued: null, organic_cert_expires: null },
  documents: [], documents_viewable: false, updated_at: null, mrp_paise: null, seller_price_paise: null, seller_mrp_paise: null, admin_priced_at: null,
};

describe("product review page", () => {
  beforeEach(() => {
    api.productGet.mockResolvedValue(product);
  });

  it("highlights the organic claim, flags a missing certificate and shows every image and listing detail", async () => {
    search.set("from", "approvals");
    renderIn(<ProductReviewView productId="p1" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Organic Carrots" })).toBeInTheDocument();
    expect(screen.getAllByText("Organic: certified").length).toBeGreaterThan(0);
    expect(screen.getByText("Organic claim without a certificate on file")).toBeInTheDocument();
    expect(screen.getByText("Certificate numbers differ")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "All product images (2)" })).toBeInTheDocument();
    expect(within(document.getElementById("other")!).getByText("Packed by")).toBeInTheDocument();
    expect(within(document.getElementById("inventory")!).getByText("500 g", { selector: "td:last-child, td:nth-child(2)" })).toBeInTheDocument();
    expect(screen.getByText("20% below MRP")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to product approvals" })).toHaveAttribute("href", "/admin/products/approvals");
    search.delete("from");
  });
});

describe("final prices on approval", () => {
  beforeEach(() => {
    api.productGet.mockResolvedValue(product);
    api.productApprove.mockReset();
    api.productApprove.mockResolvedValue({ ...product, approval_status: "approved" });
  });

  it("checks the prices and sends only the options that changed", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    renderIn(<ProductReviewView productId="p1" />);
    const price = await screen.findByLabelText("Final selling price for 500 g, in rupees");
    const mrp = screen.getByLabelText("Final MRP for 500 g, in rupees");
    expect(price).toHaveValue("40");
    expect(mrp).toHaveValue("50");

    await user.clear(mrp);
    await user.type(mrp, "35");
    expect(screen.getByText("The MRP can't be below the selling price.")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Approve" })[0]!);
    expect(screen.queryByRole("dialog")).toBeNull(); // refused until the prices are valid

    await user.clear(price);
    await user.type(price, "32.50");
    await user.clear(mrp);
    await user.type(mrp, "45");
    expect(screen.getByText("28% below MRP")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Approve" })[0]!);
    await user.click(await screen.findByRole("button", { name: "Approve with final prices" }));
    expect(api.productApprove).toHaveBeenCalledWith("p1", { variants: [{ id: "v1", price_paise: 3250, mrp_paise: 4500 }] });
  });

  it("approves with the seller's prices when nothing changed", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    renderIn(<ProductReviewView productId="p1" />);
    await screen.findByLabelText("Final selling price for 500 g, in rupees");
    await user.click(screen.getAllByRole("button", { name: "Approve" })[0]!);
    await user.click(await screen.findByRole("button", { name: "Approve and list" }));
    expect(api.productApprove).toHaveBeenCalledWith("p1", undefined);
  });
});

describe("seller delivery pincode", () => {
  beforeEach(() => {
    api.sellerGet.mockResolvedValue(seller);
    api.setPincodes.mockReset();
    api.setPincodes.mockResolvedValue({ ...seller, serviceable_pincodes: ["643001"] });
  });

  it("takes one pincode, filled from the registration in one click", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    renderIn(<SellerReviewView sellerId="s1" />);
    const input = await screen.findByLabelText("Delivery pincode (one per seller)");
    await user.type(input, "6430");
    expect(screen.getByText("Enter a 6-digit pincode.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save pincode" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Use 643001" }));
    expect(input).toHaveValue("643001");
    await user.click(screen.getByRole("button", { name: "Save pincode" }));
    expect(api.setPincodes).toHaveBeenCalledWith("s1", ["643001"]);
  });

  it("warns about several pincodes from before the rule and saves just one", async () => {
    api.sellerGet.mockResolvedValue({ ...seller, serviceable_pincodes: ["641001", "641010"] });
    const user = (await import("@testing-library/user-event")).default.setup();
    renderIn(<SellerReviewView sellerId="s1" />);
    expect(await screen.findByText("More than one pincode on record")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Delivery pincode (one per seller)"), "641010");
    await user.click(screen.getByRole("button", { name: "Save pincode" }));
    expect(api.setPincodes).toHaveBeenCalledWith("s1", ["641010"]);
  });
});
