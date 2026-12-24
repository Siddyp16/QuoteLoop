import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import styles from "../marketing.module.css";

export const metadata: Metadata = {
  title: "Terms of service draft | QuoteLoop",
  robots: { index: false },
};

export default function TermsPage() {
  return (
    <div className={styles.site}>
      <main className={styles.legal}>
        <Link href="/" aria-label="QuoteLoop home">
          <Brand />
        </Link>
        <h1>Terms of service</h1>
        <p className={styles.draft}>
          <strong>Draft for review.</strong> Before publication, confirm the
          product and commercial terms, replace the bracketed text, and obtain
          legal review.
        </p>
        <p>
          QuoteLoop provides this beta service for businesses managing quotes
          and follow-ups. These draft terms take effect on December 24, 2026.
          Contact siddharthpetrovic@gmail.com with questions.
        </p>
        <h2>Your workspace</h2>
        <p>
          Use QuoteLoop for a business you are authorized to represent. Protect
          your login details, keep your records accurate, and report unexpected
          account activity to siddharthpetrovic@gmail.com.
        </p>
        <h2>Customer information and communication</h2>
        <p>
          Only enter customer information you have permission to use. Respect
          communication preferences and opt-outs. Do not use QuoteLoop for
          unsolicited outreach, to mislead customers, or to access another
          business’s records.
        </p>
        <p>
          [Describe ownership of customer records and the permission needed to
          process them when providing the service.]
        </p>
        <h2>Reminders and outcomes</h2>
        <p>
          Review a message before sharing it. Demo messages are simulations.
          Check your own records to confirm delivery, bookings, completed work,
          and payments. The dashboard reflects the quote statuses you record.
        </p>
        <h2>Pricing and cancellation</h2>
        <p>
          The demo is free. The proposed monthly price may change before launch.
          [Add approved subscription terms, taxes, renewal timing, cancellation
          procedures, and refund policy before enabling billing.]
        </p>
        <h2>Leaving QuoteLoop</h2>
        <p>
          Export the records you want to keep before deleting your account.
          [Describe suspension, account closure, and the period available to
          retrieve records.]
        </p>
        <h2>Service terms and changes</h2>
        <p>
          [Add reviewed terms covering availability, responsibility for losses,
          dispute handling, governing law, and how changes will be announced.]
        </p>
        <nav aria-label="Related pages">
          <Link href="/">Home</Link>
          <Link href="/privacy">Privacy policy</Link>
        </nav>
      </main>
    </div>
  );
}
