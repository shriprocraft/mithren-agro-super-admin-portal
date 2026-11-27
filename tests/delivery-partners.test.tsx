import * as React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/admin/toast";
import { PartnerCreateView } from "@/components/delivery-partners/partner-create";
import { CredentialCard, PincodeInput, credentialsMessage } from "@/components/delivery-partners/partner-parts";
import { ApiError } from "@/lib/api/client";
import type { PartnerWithCredentials, ProvisionedPartnerDetail } from "@/lib/api/types";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const api = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/api/admin", () => ({ deliveryPartnersApi: { create: api.create } }));

function Pincodes({ initial = [] as string[] }) {
  const [codes, setCodes] = React.useState(initial);
  return (
    <>
      <PincodeInput id="pins" value={codes} onChange={setCodes} />
      <output data-testid="codes">{codes.join(",")}</output>
    </>
  );
}

describe("pincode input", () => {
  it("adds pasted and typed pincodes once each and keeps invalid ones in the box with a message", async () => {
    const user = userEvent.setup();
    render(<Pincodes />);
    const box = screen.getByRole("textbox");
    await user.click(box);
    await user.paste("641010, 641001 641010");
    expect(screen.getByTestId("codes")).toHaveTextContent("641010,641001");
    await user.type(box, "64100{Enter}");
    expect(screen.getByText("64100 isn't a 6-digit pincode.")).toBeInTheDocument();
    expect(box).toHaveValue("64100");
    await user.clear(box);
    await user.type(box, "600001,");
    expect(screen.getByTestId("codes")).toHaveTextContent("641010,641001,600001");
    await user.click(screen.getByRole("button", { name: "Remove pincode 641001" }));
    expect(screen.getByTestId("codes")).toHaveTextContent("641010,600001");
  });
});

describe("credential card", () => {
  it("shows the login ID and password once, and copies a ready-to-send message", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const creds = { login_id: "arun@example.com", password: "Kx7p-Rm4t-Wq9z", portal_url: "https://delivery.example.com", email_delivery_status: "sent" as const, email_delivery_error: null };
    render(<CredentialCard name="Arun Kumar" credentials={creds} title="Delivery Portal login details" />);
    expect(screen.getByTestId("temporary-password")).toHaveTextContent("Kx7p-Rm4t-Wq9z");
    expect(screen.getByText("This password won't be shown again")).toBeInTheDocument();
    expect(screen.getByText("Login details emailed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy credentials" }));
    expect(writeText).toHaveBeenCalledWith(credentialsMessage("Arun Kumar", creds));
    expect(credentialsMessage("Arun Kumar", creds)).toContain("Temporary password: Kx7p-Rm4t-Wq9z");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });
});

const created = (over: Partial<ProvisionedPartnerDetail> = {}): PartnerWithCredentials => ({
  partner: {
    id: "p1", full_name: "Arun Kumar", phone: "+919876543210", email: null, vehicle_type: null, vehicle_number: null, account_status: "active",
    approval_status: "approved", availability_status: "unavailable", pincodes: ["641001", "641010"], active_orders: 0, delivered_orders: 0,
    must_change_password: true, last_login_at: null, created_at: "2026-11-26T10:00:00Z", provisioned_by_admin: true, driving_license_number: null,
    bank_account_last4: null, ifsc_code: null, identity_type: null, identity_last4: null, offline_id_note: null, created_by: "Ops Admin",
    account_status_changed_at: null, password_changed_at: null, locked_until: null, assignments: [], ...over,
  },
  credentials: { login_id: "arun@example.com", password: "Kx7p-Rm4t-Wq9z", portal_url: null, email_delivery_status: "failed", email_delivery_error: "not_configured" },
});

describe("add delivery partner", () => {
  beforeEach(() => {
    api.create.mockReset();
  });

  it("checks the form, creates the partner with a generated password and shows the credentials once", async () => {
    const user = userEvent.setup();
    api.create.mockResolvedValue(created());
    render(<ToastProvider><PartnerCreateView /></ToastProvider>);
    await user.click(screen.getByRole("button", { name: "Create partner and issue password" }));
    expect(screen.getByText("Enter the partner's full name.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one serviceable pincode.")).toBeInTheDocument();
    expect(screen.getByText("Enter the partner's email: it is their Delivery Portal login ID.")).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Full name/), "Arun Kumar");
    await user.type(screen.getByLabelText(/Delivery Portal login ID/), "Arun@Example.com");
    await user.type(screen.getByLabelText(/Mobile number/), "98765 43210");
    await user.type(screen.getByLabelText(/Serviceable pincodes/), "641010 641001{Enter}");
    await user.click(screen.getByRole("button", { name: "Create partner and issue password" }));

    expect(api.create).toHaveBeenCalledWith({
      full_name: "Arun Kumar", phone: "98765 43210", pincodes: ["641010", "641001"], email: "arun@example.com", vehicle_type: null, vehicle_number: null,
      driving_license_number: null, offline_id_note: null,
    });
    expect(await screen.findByRole("heading", { name: "Arun Kumar can now sign in" })).toBeInTheDocument();
    const card = screen.getByRole("region", { name: "Delivery Portal login details" });
    expect(within(card).getByText("arun@example.com")).toBeInTheDocument();
    expect(within(card).getByText("The login details email wasn't sent")).toBeInTheDocument();
    expect(within(card).getByTestId("temporary-password")).toHaveTextContent("Kx7p-Rm4t-Wq9z");
    expect(screen.getByRole("link", { name: "Open Arun Kumar's page" })).toHaveAttribute("href", "/admin/delivery-partners/p1");
  });

  it("sends a chosen password and shows a taken mobile number on its field", async () => {
    const user = userEvent.setup();
    api.create.mockRejectedValue(new ApiError(409, "phone_taken", "Another delivery partner already uses this mobile number."));
    render(<ToastProvider><PartnerCreateView /></ToastProvider>);
    await user.type(screen.getByLabelText(/Full name/), "Arun Kumar");
    await user.type(screen.getByLabelText(/Delivery Portal login ID/), "arun@example.com");
    await user.type(screen.getByLabelText(/Mobile number/), "9876543210");
    await user.type(screen.getByLabelText(/Serviceable pincodes/), "641010{Enter}");
    await user.click(screen.getByLabelText("Set the password myself"));
    await user.type(screen.getByLabelText(/Temporary password/), "short");
    await user.click(screen.getByRole("button", { name: "Create partner and issue password" }));
    expect(screen.getByText("At least 10 characters, with letters and numbers.", { selector: "p.text-destructive" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/Temporary password/));
    await user.type(screen.getByLabelText(/Temporary password/), "Delivery2026x");
    await user.click(screen.getByRole("button", { name: "Create partner and issue password" }));
    expect(await screen.findByText("Another delivery partner already uses this mobile number.")).toBeInTheDocument();
    expect(api.create.mock.calls[0]![0]).toMatchObject({ password: "Delivery2026x" });
    expect(screen.queryByTestId("temporary-password")).toBeNull();
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});
