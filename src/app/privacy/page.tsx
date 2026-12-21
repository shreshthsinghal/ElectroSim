import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy and data handling · ElectroSim",
};

const UPDATED = "22 December 2026";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-[15px] leading-relaxed text-neutral-800">
      <a href="/" className="text-sm text-blue-700 underline">← Back to ElectroSim</a>
      <h1 className="mt-6 text-3xl font-bold text-neutral-900">Privacy and data handling</h1>
      <p className="mt-2 text-sm text-neutral-500">Last updated {UPDATED}</p>

      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-semibold text-neutral-900">In short</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>There are no accounts, no sign-in, no analytics and no advertising trackers.</li>
          <li>CV files you upload for mechanism analysis are <strong>not stored</strong>.</li>
          <li>The only things kept on our server are sessions you choose to save in Workspace, and a simple activity count.</li>
          <li>Saved sessions are visible to <strong>every</strong> visitor, so do not save confidential work.</li>
        </ul>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-semibold text-neutral-900">Uploaded CV files</h2>
        <p>
          When you use Mechanism Analysis or Batch Processing, your file is read in your browser and the
          potential–current values are sent to an ElectroSim server function. The function computes the
          result and returns it. ElectroSim does not write the data to its database or to its logs; it is
          discarded when the request finishes. Server functions run on Vercel in the United States.
        </p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-semibold text-neutral-900">What is stored on the server</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Workspace sessions</strong>, only when you click “Save”: the session name and the Simulation
            Studio parameters and results you chose to include. They stay until someone deletes them, and any
            visitor can view, load or delete them.
          </li>
          <li>
            <strong>Activity log</strong>: short event labels such as “Simulation · reversible · 100 mV/s” or a
            report export, with a timestamp, used for the dashboard counters. No personal data is recorded.
          </li>
          <li>
            <strong>Assignments and grading</strong> are switched off until instructor sign-in exists.
          </li>
        </ul>
        <p>The database is hosted by Supabase (PostgreSQL) in Mumbai, India.</p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-semibold text-neutral-900">What is stored in your browser</h2>
        <p>
          Your chosen role, display theme and quiz progress are kept in your browser’s local storage so the site
          remembers them. They never leave your device; clearing your browser data removes them.
        </p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-semibold text-neutral-900">Hosting providers</h2>
        <p>
          Vercel and Supabase may keep standard technical logs (for example IP address, time and requested
          address) under their own privacy policies. ElectroSim does not use these logs to identify visitors.
        </p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-semibold text-neutral-900">Questions or deletion requests</h2>
        <p>
          Open an issue at{" "}
          <a className="text-blue-700 underline" href="https://github.com/shreshthsinghal/ElectroSim/issues">
            github.com/shreshthsinghal/ElectroSim/issues
          </a>
          , for example to ask for a saved session to be removed.
        </p>
      </section>
    </main>
  );
}
