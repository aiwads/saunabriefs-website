"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { SIZES, PRICE_CENTS, MAX_QTY, BOX_CONTENTS, formatPrice, type Size } from "@/lib/catalog";
import SizeChart from "./SizeChart";

// Text labels drawn over a photo (real text stays sharp at any size).
// x/y = label centre as % of the photo; lines = one string per line.
type PhotoLabel = { lines: string[]; x: number; y: number };

// src: null = placeholder until the real photo is added to /public
const IMAGES: { src: string | null; alt: string; labels?: PhotoLabel[] }[] = [
  { src: "/product-ice-pack.jpg", alt: "Sauna Briefs in black with the ice pack in the pouch" },
  {
    src: "/product-kit.jpg",
    alt: "What's in the kit: Sauna Briefs, 2 removable ice packs and a cooler case",
    labels: [
      { lines: ["2 removable", "gel packs"], x: 16.5, y: 34 },
      { lines: ["Cooler", "case", "included"], x: 87.5, y: 26 },
      { lines: ["Dedicated", "pouch"], x: 81, y: 60 },
    ],
  },
  { src: "/product-lifestyle.jpg", alt: "Man relaxing in a wooden sauna wearing Sauna Briefs" },
  { src: "/product-insert-pack.jpg", alt: "Sliding the ice pack into the Sauna Briefs pouch" },
  { src: "/product-close-up.jpg", alt: "Close-up of Sauna Briefs in black on the body, showing the ice pack pouch and waistband" },
  {
    src: "/product-compare-v2.jpg",
    alt: "Comparison chart: Sauna Briefs vs other brands vs regular underwear. Sauna Briefs has all six: ice pack pocket built in, stretch fit, gym-bag cooler included, 2 ice packs included, no add-ons to buy, free shipping with no minimum. Other brands have only the ice pack pocket; regular underwear has only stretch fit.",
  },
];

type Stock = Record<Size, number> | null; // null = unknown; the server is the real gate

export default function BuySection() {
  const [stock, setStock] = useState<Stock>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [qty, setQty] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [image, setImage] = useState(0);
  const [chartOpen, setChartOpen] = useState(false);
  const touchX = useRef<number | null>(null);

  const step = (d: number) => setImage((i) => (i + d + IMAGES.length) % IMAGES.length);
  const onGalleryKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  };

  useEffect(() => {
    let alive = true;
    fetch("/api/stock", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => alive && setStock(d?.stock ?? null))
      .catch(() => alive && setStock(null));
    return () => {
      alive = false;
    };
  }, []);

  // Browser Back from Stripe can restore this page from the back/forward cache with the button still pending.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setPending(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const inStock = (s: Size) => stock === null || stock[s] > 0;
  const allSoldOut = stock !== null && SIZES.every((s) => stock[s] <= 0);
  const maxQty = size && stock ? Math.min(MAX_QTY, stock[size]) : MAX_QTY;

  const pickSize = (s: Size) => {
    setSize(s);
    setError(null);
    const cap = stock ? Math.min(MAX_QTY, stock[s]) : MAX_QTY;
    setQty((q) => Math.max(1, Math.min(q, cap)));
  };

  const buy = async () => {
    if (pending) return;
    if (!size) {
      setError("Pick a size first.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ size, quantity: qty }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return; // keep the button disabled while the browser leaves
      }
      setError(data.error ?? "Checkout is unavailable right now. Please try again.");
    } catch {
      setError("Checkout is unavailable right now. Please try again.");
    }
    setPending(false);
  };

  return (
    <section className="product" id="shop">
      <div className="buy-gallery" onKeyDown={onGalleryKey}>
        <div
          className="product-visual"
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
          }}
        >
          {/* Every photo is mounted and stacked; only the active one shows. They all load together,
              so switching is instant and labels never appear over the previous photo. */}
          {IMAGES.map((img, i) => (
            <div key={img.alt} className={`gallery-slide${i === image ? " is-active" : ""}`} aria-hidden={i !== image}>
              {img.src ? (
                <Image
                  src={img.src}
                  alt={i === image ? img.alt : ""}
                  fill
                  quality={90}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  style={{ objectFit: "cover" }}
                />
              ) : (
                <div className="img-placeholder" role="img" aria-label={`${img.alt} (photo coming soon)`}>
                  <span>{img.alt}</span>
                  <small>Photo coming soon</small>
                </div>
              )}
              {img.labels && (
                <div className="photo-labels">
                  {img.labels.map((l) => (
                    <span key={l.lines.join(" ")} className="photo-label" style={{ left: `${l.x}%`, top: `${l.y}%` }}>
                      {l.lines.map((line, j) => (
                        <span key={j}>{line}</span>
                      ))}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          <button type="button" className="gallery-arrow is-prev" onClick={() => step(-1)} aria-label="Previous photo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" className="gallery-arrow is-next" onClick={() => step(1)} aria-label="Next photo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
        <div className="buy-thumbs">
          {IMAGES.map((img, i) => (
            <button
              key={img.alt}
              className={`buy-thumb${i === image ? " is-active" : ""}`}
              onClick={() => setImage(i)}
              aria-label={`Show image ${i + 1}: ${img.alt}`}
            >
              {img.src ? (
                <Image src={img.src} alt="" fill sizes="120px" style={{ objectFit: "cover" }} />
              ) : (
                <div className="img-placeholder is-thumb"><span>{img.alt}</span></div>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="product-info">
        <p className="product-label">Sauna Briefs™ · Black</p>
        <h2 className="product-name">
          Built For<em>The Heat.</em>
        </h2>
        <div className="product-price-row">
          <span className="product-price">{formatPrice(PRICE_CENTS)}</span>
          <span className="product-price-note">Free US shipping</span>
        </div>

        <div className="buy-box">
          <p className="buy-box-label">What&apos;s in the box</p>
          <ul>
            {BOX_CONTENTS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="buy-box-note">Ice packs are reusable.</p>
        </div>

        <div className="buy-row-label">
          <span>Size</span>
          <button className="buy-link" onClick={() => setChartOpen(true)}>Size chart</button>
        </div>
        <div className="size-grid">
          {SIZES.map((s) => {
            const out = !inStock(s);
            return (
              <button
                key={s}
                className={`size-btn${size === s ? " is-selected" : ""}${out ? " is-out" : ""}`}
                onClick={() => pickSize(s)}
                disabled={out}
                aria-disabled={out}
                aria-pressed={size === s}
                aria-label={out ? `${s} — sold out` : s}
              >
                {s}
              </button>
            );
          })}
        </div>

        <div className="buy-action">
          <div className="qty">
            <button aria-label="Decrease quantity" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1}>
              −
            </button>
            <span data-testid="qty">{qty}</span>
            <button
              aria-label="Increase quantity"
              onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
              disabled={qty >= maxQty}
            >
              +
            </button>
          </div>
          <button className="product-btn" onClick={buy} disabled={pending || allSoldOut}>
            {allSoldOut ? "Sold out" : pending ? "Opening checkout…" : "Buy Now"}
          </button>
        </div>
        {error && (
          <p className="buy-error" role="alert">
            {error}
          </p>
        )}
        <div className="buy-pay" aria-label="Payment options at checkout">
          <span className="buy-pay-label">Pay with</span>
          <span className="pay-badge">Apple Pay</span>
          <span className="pay-badge">Google Pay</span>
          <span className="pay-badge">Link</span>
          <span className="pay-badge">Card</span>
        </div>
        <p className="buy-tax">+ tax where applicable</p>
        <div className="buy-trust">
          <span>Free US shipping</span>
          <Link href="/returns">30-day size exchanges</Link>
          <span>Secure checkout by Stripe</span>
        </div>
      </div>
      <SizeChart open={chartOpen} onClose={() => setChartOpen(false)} />
    </section>
  );
}
