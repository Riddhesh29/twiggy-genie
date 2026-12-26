import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ClipboardList, Clock, ReceiptText, UtensilsCrossed } from "lucide-react";
import { DiningMark } from "@/components/DiningMark";

export const metadata: Metadata = {
  title: "Returns & Refunds | Twiggy Genie",
  description: "Learn about food order cancellations, issues and refund handling in the Twiggy Genie demo."
};

const sections = [
  {
    icon: Clock,
    title: "Cancel an order",
    text: "Open Orders, select the order and use Cancel while its status is Placed or Accepted. Once preparation begins, the app no longer offers cancellation."
  },
  {
    icon: UtensilsCrossed,
    title: "Food returns and order issues",
    text: "Prepared food is perishable, so physical returns are generally unsuitable. Wrong, missing, damaged or unsafe items may warrant a remedy. Keep your order number and any relevant photos if you need to report an issue."
  },
  {
    icon: ReceiptText,
    title: "Refunds",
    text: "For eligible issues, a real service would review the order and determine the appropriate refund or other remedy under applicable law. This demo does not collect payments or process refunds."
  },
  {
    icon: ClipboardList,
    title: "Reporting an issue",
    text: "Note the order number, affected items and what happened. The demo does not include a support or refund submission channel. For consumer guidance in India, visit the National Consumer Helpline."
  }
];

export default function ReturnsRefundsPage() {
  return (
    <main className="policy-page">
      <div className="policy-container">
        <Link href="/" className="policy-back"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Twiggy Genie</Link>
        <header className="policy-hero">
          <span className="dining-brand-mark h-10 w-10"><DiningMark /></span>
          <span className="dining-eyebrow"><span className="dining-dot" /> CUSTOMER POLICIES</span>
          <h1 className="dining-title">Returns &amp; refunds</h1>
          <p>What to know about cancellations and food order issues.</p>
        </header>
        <div className="policy-notice">
          Twiggy Genie is a simulated ordering experience. No payment is collected in this demo. Your applicable consumer rights remain unaffected.
        </div>
        <div className="policy-sections">
          {sections.map(({ icon: Icon, title, text }) => (
            <section key={title} className="policy-section">
              <span className="policy-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <h2>{title}</h2>
                <p>{text}</p>
                {title === "Reporting an issue" && (
                  <a href="https://consumerhelpline.gov.in/" className="policy-link">National Consumer Helpline ↗</a>
                )}
              </div>
            </section>
          ))}
        </div>
        <p className="policy-reference">
          Reference · <a href="https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf">India’s Consumer Protection (E-Commerce) Rules, 2020 ↗</a>
        </p>
        <Link href="/orders" className="cart-primary-action">View orders</Link>
      </div>
    </main>
  );
}
