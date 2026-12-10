import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatBp, paiseToRupeesInput, percentToBp, rupeesToPaise } from "@/lib/money";

type Client = typeof import("@/lib/api/client");

function json(status: number, body: unknown) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function loadClient(base = "https://api.example.com/"): Promise<Client> {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_ADMIN_API_URL", base);
  return import("@/lib/api/client");
}

describe("admin API client", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends the ngrok header to ngrok tunnels only, never to the production API", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(200, { ok: true })));
    await (await loadClient("https://api.example.com")).api.get("/auth/me");
    expect((fetchMock.mock.calls.at(-1)![1]?.headers as Record<string, string>)["ngrok-skip-browser-warning"]).toBeUndefined();
    await (await loadClient("https://abc.ngrok-free.app")).api.get("/auth/me");
    expect((fetchMock.mock.calls.at(-1)![1]?.headers as Record<string, string>)["ngrok-skip-browser-warning"]).toBe("1");
  });

  it("never doubles the API path when the configured address already ends in /api/v1", async () => {
    for (const base of ["https://api.example.com/api/v1", "https://api.example.com/api/v1/", "https://api.example.com/api/v1/admin"]) {
      const client = await loadClient(base);
      expect(client.API_BASE_URL).toBe("https://api.example.com");
      fetchMock.mockImplementation(() => Promise.resolve(json(200, { ok: true })));
      await client.api.get("/auth/me");
      expect(fetchMock.mock.calls.at(-1)![0]).toBe("https://api.example.com/api/v1/admin/auth/me");
    }
  });

  it("sends the session cookie on every call and the CSRF token only on writes", async () => {
    const client = await loadClient();
    client.setCsrfToken("csrf-123");
    fetchMock.mockImplementation(() => Promise.resolve(json(200, { ok: true })));
    await client.api.get("/sellers", { status: "pending", q: "" });
    await client.api.post("/sellers/x/approve");
    await client.api.patch("/settings", { branding: { marketplace_name: "M", tagline: "" } });
    await client.api.delete("/content/faqs/x");

    const [getUrl, getInit] = fetchMock.mock.calls[0]!;
    expect(getUrl).toBe("https://api.example.com/api/v1/admin/sellers?status=pending");
    expect(getInit?.credentials).toBe("include");
    expect((getInit?.headers as Record<string, string>)["X-CSRF-Token"]).toBeUndefined();
    for (const [, init] of fetchMock.mock.calls.slice(1)) {
      expect(init?.credentials).toBe("include");
      expect((init?.headers as Record<string, string>)["X-CSRF-Token"]).toBe("csrf-123");
    }
    expect(fetchMock.mock.calls[2]![1]?.body).toBe(JSON.stringify({ branding: { marketplace_name: "M", tagline: "" } }));
  });

  it("reports an expired session to listeners, but not a wrong password", async () => {
    const client = await loadClient();
    const expired = vi.fn();
    client.onSessionExpired(expired);
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: "invalid_credentials", message: "Incorrect email or password." } }));
    await expect(client.request("/auth/login", { method: "POST", body: {}, quiet401: true })).rejects.toMatchObject({ code: "invalid_credentials" });
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: "invalid_credentials", message: "x" } }));
    await expect(client.api.get("/dashboard")).rejects.toMatchObject({ status: 401 });
    expect(expired).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(json(401, { error: { code: "session_expired", message: "Sign in again." } }));
    await expect(client.api.get("/dashboard")).rejects.toMatchObject({ code: "session_expired" });
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("turns API errors into messages with their field problems", async () => {
    const client = await loadClient();
    fetchMock.mockResolvedValueOnce(json(422, { error: { code: "validation_error", message: "Some details need correcting.", fields: { ends_at: "The end must be on or after the start" } } }));
    const error = await client.api.post("/promotions/coupons", {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(client.ApiError);
    expect(client.errorMessage(error)).toBe("Some details need correcting. ends at: The end must be on or after the start.");
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(client.api.get("/staff")).rejects.toMatchObject({ code: "network_error" });
  });

  it("reads every page of a list and returns undefined for 204", async () => {
    const client = await loadClient();
    const page = (offset: number, count: number) => json(200, { items: Array.from({ length: count }, (_, i) => offset + i), total: 150, limit: 100, offset });
    fetchMock.mockResolvedValueOnce(page(0, 100)).mockResolvedValueOnce(page(100, 50));
    const all = await client.getAll<number>("/orders", { status: "delivered" });
    expect(all.items).toHaveLength(150);
    expect(all.total).toBe(150);
    expect(String(fetchMock.mock.calls[1]![0])).toContain("offset=100");
    fetchMock.mockResolvedValueOnce(json(204, null));
    await expect(client.api.delete("/content/faqs/x")).resolves.toBeUndefined();
  });

  it("refuses to call anything when the API address isn't configured", async () => {
    const client = await loadClient("");
    expect(client.apiConfigured).toBe(false);
    await expect(client.api.get("/dashboard")).rejects.toMatchObject({ code: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serves relative media paths from the API host", async () => {
    const client = await loadClient();
    expect(client.mediaUrl("/uploads/a.jpg")).toBe("https://api.example.com/uploads/a.jpg");
    expect(client.mediaUrl("https://cdn.example.com/b.jpg")).toBe("https://cdn.example.com/b.jpg");
    expect(client.mediaUrl(null)).toBeNull();
  });
});

describe("money input", () => {
  it("converts rupees to whole paise without floating point", () => {
    expect(rupeesToPaise("120")).toBe(12000);
    expect(rupeesToPaise("120.5")).toBe(12050);
    expect(rupeesToPaise("0.29")).toBe(29);
    expect(rupeesToPaise("1,250.75")).toBe(125075);
    for (const bad of ["", "abc", "1.234", "-5", "1e3"]) expect(rupeesToPaise(bad)).toBeNull();
    expect(paiseToRupeesInput(12050)).toBe("120.50");
    expect(paiseToRupeesInput(12000)).toBe("120");
  });

  it("converts commission percentages to basis points", () => {
    expect(percentToBp("8")).toBe(800);
    expect(percentToBp("7.5")).toBe(750);
    expect(percentToBp("0.25")).toBe(25);
    expect(percentToBp("101")).toBeNull();
    expect(formatBp(800)).toBe("8%");
    expect(formatBp(750)).toBe("7.5%");
    expect(formatBp(25)).toBe("0.25%");
  });
});
