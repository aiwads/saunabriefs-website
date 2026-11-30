import type Stripe from "stripe";
import { isSize, MAX_QTY, PRICE_CENTS, BOX_CONTENTS, type Size } from "./catalog";
import type { PriceInfo } from "./stock";

export type CheckoutRequest = { ok: true; size: Size; quantity: number } | { ok: false; error: string };

export function validateCheckoutRequest(body: unknown): CheckoutRequest {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request." };
  const { size, quantity } = body as Record<string, unknown>;
  if (!isSize(size)) return { ok: false, error: "Pick a size first." };
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) {
    return { ok: false, error: `Quantity must be between 1 and ${MAX_QTY}.` };
  }
  return { ok: true, size, quantity };
}

/** Returns a customer-facing error if the size can't cover the quantity, else null. */
export function checkStock(info: PriceInfo, size: Size, quantity: number): string | null {
  if (!info.priceId || info.stock <= 0) return `Size ${size} is sold out.`;
  if (quantity > info.stock) return `Only ${info.stock} left in size ${size}.`;
  return null;
}

export function buildCheckoutParams(a: {
  priceId: string;
  size: Size;
  quantity: number;
  origin: string;
  taxEnabled: boolean;
}): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    // Inline price so the Checkout line item can name the size. The size's real Stripe Price (which holds the
    // stock count) travels in metadata.price_id, and the webhook decrements that one.
    line_items: [
      {
        quantity: a.quantity,
        price_data: {
          currency: "usd",
          unit_amount: PRICE_CENTS,
          tax_behavior: "exclusive",
          product_data: {
            name: `Sauna Briefs Kit (Size ${a.size})`,
            description: `${BOX_CONTENTS.join(", ")}. Black.`,
            tax_code: "txcd_30011000",
          },
        },
      },
    ],
    shipping_address_collection: { allowed_countries: ["US"] },
    shipping_options: [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          fixed_amount: { amount: 0, currency: "usd" },
          display_name: "Free US shipping",
          tax_behavior: "exclusive",
        },
      },
    ],
    automatic_tax: { enabled: a.taxEnabled },
    // Stripe's minimum. Unpaid sessions close quickly so two buyers can't both hold the last unit for a day.
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
    success_url: `${a.origin}/thank-you?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${a.origin}/#shop`,
    metadata: { size: a.size, price_id: a.priceId },
    payment_intent_data: { metadata: { size: a.size, quantity: String(a.quantity) } },
  };
}
