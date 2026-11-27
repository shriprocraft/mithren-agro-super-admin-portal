"use client";

import * as React from "react";
import { InlineAlert } from "@/components/admin/primitives";
import { Input } from "@/components/ui/input";
import type { ApprovePrices, ProductDetail } from "@/lib/api/types";
import { formatINR } from "@/lib/format";

/** One editable price row: the product itself (no options) or one option. Amounts are typed in rupees. */
export interface PriceRow {
  key: string;
  label: string;
  /** What the seller asked for (their original request when an administrator already changed it). */
  sellerPrice: number;
  sellerMrp: number | null;
  price: string;
  mrp: string;
}

const toRupees = (paise: number | null) => (paise === null ? "" : String(paise / 100));

/** "36", "36.5", "36.50" → 3650 paise; anything else → null. */
export function toPaise(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

export function priceRows(p: ProductDetail): PriceRow[] {
  if (!p.variants.length) {
    return [{ key: "product", label: "Product", sellerPrice: p.seller_price_paise ?? p.price_paise, sellerMrp: p.seller_price_paise !== null ? p.seller_mrp_paise : p.mrp_paise,
      price: toRupees(p.price_paise), mrp: toRupees(p.mrp_paise) }];
  }
  return p.variants.map((v) => ({
    key: v.id, label: v.label, sellerPrice: v.seller_price_paise ?? v.price_paise, sellerMrp: v.seller_price_paise !== null ? v.seller_mrp_paise : v.mrp_paise,
    price: toRupees(v.price_paise), mrp: toRupees(v.mrp_paise),
  }));
}

/** The row's problem, if any: selling price above 0, MRP (optional) not below it. */
export function rowProblem(r: PriceRow): string | null {
  const price = toPaise(r.price);
  if (price === null || price <= 0) return "Enter a selling price above ₹0 (up to 2 decimals).";
  if (r.mrp.trim()) {
    const mrp = toPaise(r.mrp);
    if (mrp === null || mrp <= 0) return "Enter a valid MRP, or leave it empty.";
    if (mrp < price) return "The MRP can't be below the selling price.";
  }
  return null;
}

/** The approve body for the rows that changed, or undefined when every price is the current one. */
export function approveBody(p: ProductDetail, rows: PriceRow[]): ApprovePrices | undefined {
  const mrpOf = (r: PriceRow) => (r.mrp.trim() ? toPaise(r.mrp) : null);
  if (!p.variants.length) {
    const r = rows[0]!;
    const price = toPaise(r.price)!;
    const mrp = mrpOf(r);
    return price === p.price_paise && mrp === p.mrp_paise ? undefined : { price_paise: price, mrp_paise: mrp };
  }
  const changed = rows
    .map((r) => ({ r, v: p.variants.find((v) => v.id === r.key)! }))
    .filter(({ r, v }) => toPaise(r.price) !== v.price_paise || mrpOf(r) !== v.mrp_paise)
    .map(({ r }) => ({ id: r.key, price_paise: toPaise(r.price)!, mrp_paise: mrpOf(r) }));
  return changed.length ? { variants: changed } : undefined;
}

const discountOf = (price: number | null, mrp: number | null) =>
  price !== null && mrp !== null && mrp > price ? `${Math.round(((mrp - price) / mrp) * 100)}% below MRP` : "—";

export function PriceEditor({ rows, onChange, editable }: { rows: PriceRow[]; onChange: (rows: PriceRow[]) => void; editable: boolean }) {
  const set = (key: string, field: "price" | "mrp", value: string) => onChange(rows.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  const problems = rows.map(rowProblem);
  return (
    <div className="grid gap-3">
      <div className="relative overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Seller prices and final prices</caption>
          <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2">Option</th>
              <th scope="col" className="px-3 py-2 text-right">Seller&apos;s price</th>
              <th scope="col" className="px-3 py-2 text-right">Seller&apos;s MRP</th>
              <th scope="col" className="px-3 py-2">Final selling price (₹)</th>
              <th scope="col" className="px-3 py-2">Final MRP (₹)</th>
              <th scope="col" className="px-3 py-2">Discount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r, i) => (
              <tr key={r.key} className="align-top">
                <td className="px-3 py-2">{r.label}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatINR(r.sellerPrice)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.sellerMrp === null ? <span className="text-muted-foreground italic">Not provided</span> : formatINR(r.sellerMrp)}</td>
                <td className="px-3 py-2">
                  {editable ? (
                    <Input aria-label={`Final selling price for ${r.label}, in rupees`} inputMode="decimal" value={r.price} onChange={(e) => set(r.key, "price", e.target.value)} aria-invalid={Boolean(problems[i]) || undefined} className="h-9 w-32 tabular-nums" />
                  ) : (
                    <span className="tabular-nums">{toPaise(r.price) === null ? r.price : formatINR(toPaise(r.price)!)}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {editable ? (
                    <Input aria-label={`Final MRP for ${r.label}, in rupees`} inputMode="decimal" value={r.mrp} placeholder="Optional" onChange={(e) => set(r.key, "mrp", e.target.value)} aria-invalid={Boolean(problems[i]) || undefined} className="h-9 w-32 tabular-nums" />
                  ) : (
                    <span className="tabular-nums">{r.mrp ? formatINR(toPaise(r.mrp) ?? 0) : "—"}</span>
                  )}
                  {editable && problems[i] && <p className="mt-1 text-xs text-destructive">{problems[i]}</p>}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{discountOf(toPaise(r.price), r.mrp ? toPaise(r.mrp) : null)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editable && (
        <InlineAlert tone="info" title="Final prices are set when you approve">
          Change any selling price or MRP before approving; the seller&apos;s original prices are kept for reference and payouts. Customers see the MRP struck through when it is above the selling price, with “MRP inclusive of all taxes”.
        </InlineAlert>
      )}
    </div>
  );
}
