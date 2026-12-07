import Link from "next/link";
import { Topbar, Crumb } from "@/components/chrome/Topbar";
import { Footer } from "@/components/chrome/Footer";
import { TRACK_ORDER, TRACKS, TOTAL_NODES } from "@/lib/tracks";
import { formatStudyTime, totalStudySeconds } from "@/lib/layer";

export const metadata = {
  title: "Usage signals · Causeway",
  description:
    "What the site tracks, what it doesn't, and the platform-level signals that shape priorities for the next batch.",
};

/**
 * Aggregate site signals — what the platform reports about itself.
 *
 * Per-user progress lives in localStorage on the user's device.
 * Vercel Analytics captures aggregate page views and custom
 * event counts when enabled in the Vercel project; off-Vercel deploys are
 * unrecorded.
 *
 * This page surfaces what the platform reports about itself in the open.
 * It's intentionally a static signal page, not a dashboard — fancier views
 * land later if engagement justifies them.
 */
export default function UsagePage() {
  const seconds = totalStudySeconds(TRACK_ORDER.flatMap((letter) => TRACKS[letter].nodes));
  const contested = TRACK_ORDER.flatMap((l) =>
    TRACKS[l].nodes.filter((n) => n.topicContested),
  );

  return (
    <>
      <Topbar
        crumb={
          <Crumb
            segments={[
              <Link key="map" href="/" className="hover:text-ink-2 no-underline">
                Track map
              </Link>,
              <Link key="about" href="/about" className="hover:text-ink-2 no-underline">
                About
              </Link>,
              <span key="now" className="text-ink-2">
                Usage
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
        <header className="mb-12 pb-8 border-b border-rule">
          <div
            className="text-[11px] uppercase text-ink-3 mb-3"
            style={{ fontFamily: "var(--cw-mono)", letterSpacing: "0.1em" }}
          >
            About · usage signals
          </div>
          <h1
            className="text-4xl leading-[1.1] tracking-tight"
            style={{ fontFamily: "var(--cw-serif)" }}
          >
            What the platform tracks about itself.
          </h1>
          <p
            className="text-base text-ink-2 leading-relaxed mt-4 max-w-2xl"
            style={{ fontFamily: "var(--cw-serif)" }}
          >
            A summary of the lessons, widgets, and analytics on Causeway.
            Reading progress stays in your browser.
          </p>
        </header>

        <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
          <Stat label="Concept nodes" value={String(TOTAL_NODES)} sub="All shipped, 3 layers each" />
          <Stat label="Tracks" value={String(TRACK_ORDER.length)} sub="A → H" />
          <Stat label="Working models" value={String(TOTAL_NODES)} sub="Available in each lesson’s second layer" />
          <Stat label="Estimated study time" value={formatStudyTime(seconds)} sub="All three layers across the catalog" />
        </section>

        <section className="mb-12">
          <h2 className="text-2xl mb-4" style={{ fontFamily: "var(--cw-serif)" }}>
            What we report aggregate
          </h2>
          <p className="text-base text-ink-2 leading-relaxed mb-4">
            When cookieless Vercel Analytics is enabled, Causeway sends page
            views and events with details such as the lesson or widget used.
          </p>
          <ul className="space-y-2 text-sm">
            {[
              { ev: "search_open", what: "Search palette opened (Cmd-K, /, or trigger button)." },
              { ev: "search_navigate", what: "Result picked from search — surfaces which nodes are findable vs. discoverable." },
              { ev: "tutor_open", what: "Tutor opened from a lesson." },
              { ev: "tutor_ask", what: "Tutor question submitted from a lesson." },
              { ev: "layer_change", what: "Reader chose a lesson layer." },
              { ev: "model_opened", what: "A working model opened for the first time on this browser and surface." },
              { ev: "model_interaction", what: "First model input change or model action on that lesson or Lab surface." },
              { ev: "check_attempt", what: "First submitted outcome for a versioned lesson check." },
              { ev: "playbook_started", what: "First saved choice or reasoning edit." },
              { ev: "playbook_completed", what: "First saved Playbook with all eight choices and all six reasoning fields per choice." },
              { ev: "playbook_shared", what: "A Playbook link was copied successfully." },
              { ev: "scenario_shared", what: "A Lab scenario link was copied successfully." },
              { ev: "playbook_printed", what: "User printed the playbook." },
              { ev: "playbook_emailed", what: "User exported the playbook as a self-addressed email." },
              { ev: "playbook_csv", what: "User downloaded the playbook as CSV." },
            ].map((row) => (
              <li
                key={row.ev}
                className="grid sm:grid-cols-[minmax(140px,_max-content)_1fr] gap-1 sm:gap-4 py-1.5 border-b border-dashed border-rule"
              >
                <code
                  className="text-ink-2"
                  style={{ fontFamily: "var(--cw-mono)", fontSize: 12 }}
                >
                  {row.ev}
                </code>
                <span className="text-ink-3 leading-relaxed">{row.what}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl mb-4" style={{ fontFamily: "var(--cw-serif)" }}>
            Tutor and privacy
          </h2>
          <p className="text-base text-ink-2 leading-relaxed mb-4">
            When you ask the tutor, Causeway sends your question, up to two
            answered turns from the current lesson and layer, and reviewed
            lesson context to Anthropic. If you attach simulator settings,
            those settings go with that question. Your entered simulator
            balances and saved Playbook notes stay in your browser. Leave out
            personal information when you write a question. Causeway keeps the
            conversation in the open page and excludes it from application logs
            and analytics.
          </p>
          <p className="text-base text-ink-2 leading-relaxed mb-4">
            On Vercel, the tutor uses the client IP address provided by the host
            to enforce request limits. Upstash Redis receives a keyed digest and
            request counts with an expiry of about two days at most. The app
            keeps the raw address out of its Redis keys and logs. Vercel
            processes IP addresses as part of serving requests.
          </p>
          <ul className="space-y-2 text-base text-ink-2 leading-relaxed list-disc list-inside">
            <li>
              Reading progress, first check results, and saved decisions live in your browser.
              Playbook links and email include written reasoning and notes only when you select that option.
            </li>
            <li>
              Learning events use lesson IDs, layer numbers, model surfaces, and versioned check outcomes.
              Page URLs are reduced to their registered paths before analytics sends them.
            </li>
            <li>Tutor cost records contain the model and the cost calculated from token usage.</li>
          </ul>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl mb-4" style={{ fontFamily: "var(--cw-serif)" }}>How we read the counts</h2>
          <p className="text-ink-2 leading-relaxed">
            For engagement, compare first model actions with first model opens on the same surface.
            For comprehension, divide correct first submissions by all first submissions for the same assessment version.
            Use counts from the same cohort and period. Open and submission counts describe different steps of the journey.
          </p>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl mb-4" style={{ fontFamily: "var(--cw-serif)" }}>
            Topics flagged as contested
          </h2>
          {contested.length === 0 ? (
            <p className="text-base text-ink-3">No nodes are currently flagged.</p>
          ) : (
            <ul className="space-y-2">
              {contested.map((n) => (
                <li key={n.id}>
                  <Link
                    href={`/nodes/${n.id}`}
                    className="block border border-rule rounded-md p-4 hover:border-rule-strong no-underline"
                  >
                    <div
                      className="text-[10px] uppercase text-ink-3 mb-1"
                      style={{ fontFamily: "var(--cw-mono)", letterSpacing: "0.1em" }}
                    >
                      {n.id} · contested
                    </div>
                    <div className="text-base" style={{ fontFamily: "var(--cw-serif)" }}>
                      {n.title}
                    </div>
                    <p className="text-sm text-ink-3 mt-1 leading-relaxed">{n.pocket}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-sm text-ink-3 leading-relaxed">
          Questions or worried about something we don&apos;t cover? Open an
          issue on the{" "}
          <a
            href="https://github.com/RealMaxPower/causeway/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="text-gold-deep underline decoration-rule-2"
          >
            project repository
          </a>
          .
        </p>
      </main>

      <Footer />
    </>
  );
}

interface StatProps {
  label: string;
  value: string;
  sub: string;
}

function Stat({ label, value, sub }: StatProps) {
  return (
    <div className="border border-rule rounded-md p-4 bg-paper-2/40">
      <div
        className="text-[10px] uppercase text-ink-3 mb-1"
        style={{ fontFamily: "var(--cw-mono)", letterSpacing: "0.1em" }}
      >
        {label}
      </div>
      <div
        className="text-2xl"
        style={{ fontFamily: "var(--cw-serif)" }}
      >
        {value}
      </div>
      <div className="text-xs text-ink-3 leading-relaxed mt-1">{sub}</div>
    </div>
  );
}
