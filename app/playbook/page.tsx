import Link from "next/link";
import { Suspense } from "react";
import { Topbar, Crumb } from "@/components/chrome/Topbar";
import { Footer } from "@/components/chrome/Footer";
import { PlaybookForm } from "@/components/playbook/PlaybookForm";
import styles from "@/components/playbook/playbook.module.css";

export const metadata = {
  title: "Personal Macro Playbook · Causeway",
  description:
    "Eight axes from Track H, distilled into a print-friendly playbook of your own positions. Saved locally, shareable by link.",
};

export default function PlaybookPage() {
  return (
    <>
      <Topbar
        crumb={
          <Crumb
            segments={[
              <Link key="map" href="/" className="hover:text-ink-2 no-underline">
                Track map
              </Link>,
              <span key="now" className="text-ink-2">
                Personal Macro Playbook
              </span>,
            ]}
          />
        }
      />

      <main
        id="main"
        tabIndex={-1}
        className="flex-1 mx-auto max-w-3xl w-full px-4 sm:px-6 lg:px-9 py-12"
      >
        <section className={styles.hero}>
          <div className={styles.heroLabel}>
            ◇ Cross-cutting · output
            <span className="text-gold-deep">●</span>
            <span>saves locally · share by link</span>
          </div>
          <h1 className={styles.heroTitle}>Personal Macro Playbook</h1>
          <p className={styles.heroBlurb}>
            Test a Lab scenario against your choices across the eight Track H axes.
            Record what you expect, what you tested, and what would make you revisit a decision.
            Your playbook saves in this browser and can be shared or printed.
          </p>
        </section>

        <Suspense fallback={<div className={styles.skeleton}>Loading your playbook…</div>}>
          <PlaybookForm />
        </Suspense>
      </main>

      <Footer />
    </>
  );
}
