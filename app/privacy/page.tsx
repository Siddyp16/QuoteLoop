import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import styles from "../marketing.module.css";

export const metadata: Metadata = {
  title: "Privacy policy draft | QuoteLoop",
  robots: { index: false },
};

export default function PrivacyPage() {
  return (
    <div className={styles.site}>
      <main className={styles.legal}>
        <Link href="/" aria-label="QuoteLoop home">
          <Brand />
        </Link>
        <h1>Privacy policy</h1>
        <p className={styles.draft}>
          <strong>Draft for review.</strong> Before publication, confirm the
          data practices below, replace the bracketed text, and obtain legal
          review.
        </p>
        <p>
          QuoteLoop operates this beta service. This draft policy takes effect
          on December 24, 2026. Send privacy questions to
          siddharthpetrovic@gmail.com.
        </p>
        <h2>Information in your workspace</h2>
        <p>
          We use your account email and business settings to manage access and
          personalize your workspace. The records you enter may include customer
          names, email addresses, phone numbers, communication preferences,
          service descriptions, quote amounts, internal notes, and follow-up
          history.
        </p>
        <p>
          We use these records to show quote status, calculate dashboard totals,
          schedule reminders, and prepare message previews and exports.
        </p>
        <h2>Sessions and service providers</h2>
        <p>
          Cookies keep you signed in. Request limits help prevent abuse. The
          hosted version uses Supabase for account authentication and workspace
          storage. [Confirm all active providers, request logs, data locations,
          cookie lifetimes, and any transfers between countries.]
        </p>
        <h2>Local demo</h2>
        <p>
          The demo uses fictional records and simulates messages. It stores
          changes on the computer running the demo and uses a browser cookie to
          find your workspace. Keep real customer details out of the demo.
        </p>
        <h2>Export, correction, and deletion</h2>
        <p>
          You can edit records in your workspace, export your data, and request
          account deletion in Settings. Archiving a quote keeps it in the
          workspace. [Describe retention periods for active accounts, deleted
          records, logs, and backups.]
        </p>
        <p>
          If a business entered your details, contact that business about your
          quote or follow-up preferences. [Explain the roles of QuoteLoop and
          the business, applicable rights, and how to make a privacy request.]
        </p>
        <nav aria-label="Related pages">
          <Link href="/">Home</Link>
          <Link href="/terms">Terms of service</Link>
        </nav>
      </main>
    </div>
  );
}
