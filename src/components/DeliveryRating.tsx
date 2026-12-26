"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import type { OrderDTO } from "./ui-utils";

const LABELS = ["Poor", "Fair", "Good", "Very good", "Excellent"];

export function DeliveryRating({
  order,
  onUpdated
}: {
  order: OrderDTO;
  onUpdated: (order: OrderDTO) => void;
}) {
  const [rating, setRating] = useState(order.deliveryRating ?? 0);
  const [comment, setComment] = useState(order.deliveryRatingComment ?? "");
  const [editing, setEditing] = useState(!order.deliveryRating);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    if (!rating || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.id)}/delivery-rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment: comment.trim() })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message ?? "Could not save your rating.");
      onUpdated(data as OrderDTO);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your rating.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="delivery-rating-panel" aria-labelledby={`delivery-rating-${order.id}`}>
      <div>
        <span className="section-kicker">DELIVERY FEEDBACK</span>
        <h3 id={`delivery-rating-${order.id}`}>How was your delivery?</h3>
      </div>
      {editing ? (
        <>
          <div role="group" aria-label="Delivery rating, 1 to 5 stars" className="delivery-stars">
            {LABELS.map((label, index) => (
              <button
                key={label}
                type="button"
                aria-label={`${index + 1} stars · ${label}`}
                aria-pressed={rating === index + 1}
                onClick={() => setRating(index + 1)}
                className={rating > index ? "selected" : ""}
              >
                <Star className="h-5 w-5" aria-hidden="true" />
              </button>
            ))}
            <span className="text-[12px] text-tg-on-surface-variant">{rating ? LABELS[rating - 1] : "Select a rating"}</span>
          </div>
          <label className="delivery-note">
            Optional note
            <textarea
              value={comment}
              maxLength={500}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Tell us about the delivery experience"
              rows={2}
            />
          </label>
          {error && <p role="alert" className="text-[13px] text-tg-error">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!rating || saving} onClick={() => void save()} className="cart-primary-action disabled:opacity-50">
              {saving ? "Saving…" : "Save rating"}
            </button>
            {order.deliveryRating && <button type="button" onClick={() => {
              setRating(order.deliveryRating ?? 0);
              setComment(order.deliveryRatingComment ?? "");
              setError("");
              setEditing(false);
            }} className="cart-secondary-action">Cancel edit</button>}
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-[13px] font-semibold text-tg-secondary">
            Rated {order.deliveryRating}/5 · Thank you
          </p>
          <button type="button" onClick={() => setEditing(true)} className="cart-secondary-action">Edit rating</button>
        </div>
      )}
    </section>
  );
}
