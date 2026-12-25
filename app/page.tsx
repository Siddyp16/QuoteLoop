import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCheck,
  FileText,
  Plus,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { DashboardPreview } from "@/components/preview";
import { isDemo } from "@/lib/server/config";
import styles from "./marketing.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "QuoteLoop | Quote tracking and follow-up reminders",
  description:
    "Track quotes, plan follow-ups, and see which jobs customers have accepted. Explore the QuoteLoop demo for independent service businesses.",
};

const steps = [
  {
    icon: FileText,
    title: "Record a quote",
    text: "Enter the customer, service, and price. Mark the quote as sent, whether you shared it by email, over the phone, or in person.",
  },
  {
    icon: CalendarClock,
    title: "Work through your follow-ups",
    text: "See who’s due today, preview a personal message, and check off each conversation. Snooze a reminder if a customer needs more time.",
  },
  {
    icon: CheckCheck,
    title: "Record the outcome",
    text: "Mark the quote accepted, declined, or expired. The remaining reminders stop and your dashboard updates.",
  },
];

const questions = [
  {
    question: "Who is QuoteLoop for?",
    answer:
      "QuoteLoop is built for independent service providers and small crews. Detailers, landscapers, cleaners, and contractors can all use it to keep track of estimates between jobs.",
  },
  {
    question: "Does QuoteLoop send messages to customers?",
    answer:
      "This release simulates messages. You can review a message, contact the customer through your usual email or phone app, and mark the task complete in QuoteLoop.",
  },
  {
    question: "Can I change the reminder schedule?",
    answer:
      "Yes. Reminders start at 1, 3, and 7 days after a quote is sent. You can change those intervals, turn off individual reminders, or pause follow-ups. A customer can also be marked as opted out.",
  },
  {
    question: "Can I take my quotes with me?",
    answer:
      "Yes. Export your quotes as a CSV file to open in a spreadsheet. You can also archive a quote to keep its history while clearing it from your active list.",
  },
  {
    question: "What does accepted value mean?",
    answer:
      "It’s the total value of quotes you’ve marked as accepted. A customer can agree to a quote before the work is completed or paid for. Track payments in your accounting system.",
  },
];

function FollowUpExample() {
  return (
    <figure className={styles.example}>
      <figcaption>Example follow-up schedule</figcaption>
      <div className={styles.quote}>
        <strong>Exterior window cleaning</strong>
        <strong>$260</strong>
      </div>
      <ol className={styles.schedule}>
        <li>
          <span>Quote sent</span>
          <strong>Monday, May 4</strong>
        </li>
        <li>
          <span>Day 1</span>
          <strong>First check-in</strong>
        </li>
        <li className={styles.current}>
          <span>Day 3</span>
          <div>
            <strong>Second follow-up</strong>
            <p>
              Hi Sam, have you had a chance to look over the window cleaning
              quote? Happy to answer any questions.
            </p>
          </div>
        </li>
        <li>
          <span>Day 7</span>
          <strong>Final reminder</strong>
        </li>
      </ol>
    </figure>
  );
}

export default function Home() {
  const demo = isDemo();
  const start = demo ? "/demo" : "/register";

  return (
    <div className={styles.site}>
      <a href="#content" className={styles.skip}>
        Skip to content
      </a>
      <header className={styles.header}>
        <div className={styles.navBar}>
          <Link href="/" aria-label="QuoteLoop home">
            <Brand />
          </Link>
          <nav className={styles.navigation} aria-label="Main">
            <a href="#product">Product</a>
            <a href="#how-it-works">How it works</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className={styles.account}>
            <Link href="/login">Sign in</Link>
            <Link href={start} prefetch={false} className={styles.navCta}>
              {demo ? "Open demo" : "Get started"}{" "}
              <ArrowUpRight size={16} aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <main id="content">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.intro}>
            <h1 id="hero-title">
              Never miss a <span>quote follow‑up.</span>
            </h1>
            <p>
              Track every estimate, see who to contact next, and turn more
              quotes into booked jobs. All from one simple dashboard.
            </p>
            <div className={styles.actions}>
              <Link href={start} prefetch={false} className={styles.primary}>
                {demo ? "Try the demo" : "Get started free"}{" "}
                <ArrowRight size={18} aria-hidden />
              </Link>
              {demo ? (
                <a href="#how-it-works" className={styles.secondary}>
                  How it works <ArrowDown size={17} aria-hidden />
                </a>
              ) : (
                <Link href="/try" prefetch={false} className={styles.secondary}>
                  Try interactive demo <ArrowRight size={17} aria-hidden />
                </Link>
              )}
            </div>
          </div>
          <figure id="product" className={styles.product}>
            <div className={styles.frame}>
              <div className={styles.screen}>
                <div className={styles.preview} aria-hidden inert>
                  <DashboardPreview />
                </div>
              </div>
              <Link
                className={styles.previewLink}
                aria-label="Open the interactive QuoteLoop dashboard demo"
                href={demo ? "/demo" : "/try"}
                prefetch={false}
              />
            </div>
            <figcaption>
              Demo workspace with fictional customers and quotes — click to try it live
            </figcaption>
          </figure>
        </section>

        <section
          id="how-it-works"
          className={styles.workflow}
          aria-labelledby="workflow-title"
        >
          <div>
            <p className={styles.label}>How it works</p>
            <h2 id="workflow-title">From quote to decision</h2>
            <ol className={styles.steps}>
              {steps.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <Icon size={22} aria-hidden />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <FollowUpExample />
        </section>

        <section
          id="pricing"
          className={styles.pricing}
          aria-labelledby="pricing-title"
        >
          <div className={styles.plan}>
            <div>
              <p className={styles.label}>Proposed pricing</p>
              <h2 id="pricing-title">QuoteLoop Pro</h2>
              <p className={styles.price}>
                <strong>$19</strong> USD per month
              </p>
            </div>
            <ul className={styles.included}>
              {[
                "Quotes and customer directory",
                "Custom reminders and message templates",
                "Quote analytics and CSV exports",
              ].map((item) => (
                <li key={item}>
                  <Check size={18} aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
            <div className={styles.offer}>
              <Link href={start} prefetch={false} className={styles.primary}>
                {demo ? "Try the free demo" : "Create an account"}{" "}
                <ArrowRight size={18} aria-hidden />
              </Link>
              <p>No payment details needed</p>
            </div>
          </div>
        </section>

        <section id="faq" className={styles.faq} aria-labelledby="faq-title">
          <h2 id="faq-title">Frequently asked questions</h2>
          <div>
            {questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>
                  {question}
                  <Plus size={20} aria-hidden />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.navBar}>
          <Link href="/" aria-label="QuoteLoop home">
            <Brand />
          </Link>
          <nav aria-label="Footer">
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
