import { Link, Navigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Lock,
  ShieldCheck,
  UploadCloud,
  UserX,
} from "lucide-react";
import { TrustVaultLogo } from "../components/TrustVaultLogo";
import { VaultDialBackdrop } from "../components/VaultDialBackdrop";
import { useAuth } from "../context/AuthContext";

const CAPABILITIES = [
  {
    num: "01",
    title: "Private Uploads",
    description:
      "Files up to 10 MB across 12 allowed extensions are validated by MIME and magic bytes, then saved in private MongoDB GridFS with zero public URLs.",
  },
  {
    num: "02",
    title: "Granular Permissions",
    description:
      "Share documents with specific active accounts at View Only or Can Download privilege, and upgrade or downgrade access anytime.",
  },
  {
    num: "03",
    title: "Instant Revocation",
    description:
      "Revoking a share or soft-deleting a file updates MongoDB immediately so subsequent preview, download, and API requests fail closed.",
  },
  {
    num: "04",
    title: "Audit History",
    description:
      "Logins, failed attempts, uploads, shares, previews, downloads, revocations, and denied access write append-only SHA-256 linked records.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "1",
    title: "Upload Into Private Storage",
    detail:
      "Owner uploads are hashed (SHA-256) and stored as chunks in MongoDB GridFS behind authenticated Express routes.",
    icon: UploadCloud,
  },
  {
    step: "2",
    title: "Assign View Or Download Access",
    detail:
      "Supported previews (PDF, PNG, JPG, JPEG, WEBP, TXT) stream inline; view-only recipients cannot invoke raw downloads.",
    icon: Eye,
  },
  {
    step: "3",
    title: "Revoke & Verify Audit Chain",
    detail:
      "Remove recipient access immediately, inspect document trails, and verify sequence linkage end-to-end as an administrator.",
    icon: History,
  },
];

const SERVER_ENFORCEMENTS = [
  "Database-backed HttpOnly cookie sessions checked against live Session and User status on every protected call.",
  "Every document metadata, preview, download, share, and delete request re-evaluates active MongoDB records instead of caching privileges.",
  "Supported inline previews set X-Content-Type-Options: nosniff; unsupported Office files block raw file download in preview.",
  "Administrators manage accounts, verify hash chains, and log mandatory-reason interventions without reading non-owned document contents.",
];

const HONEST_BOUNDARIES = [
  {
    title: "View-only access does not prevent screenshots or copying",
    detail:
      "Once a browser renders a PDF, image, or text preview on a recipient's screen, a user can still capture screenshots, photograph the display, or copy visible content locally.",
  },
  {
    title: "Revocation cannot erase previously downloaded files",
    detail:
      "Revoking access or soft-deleting a document blocks all future server access immediately, but cannot delete or recall file copies already downloaded beforehand.",
  },
  {
    title: "No claimed external certifications or off-DB checkpoints",
    detail:
      "Audit integrity verification validates SHA-256 hash chains directly inside MongoDB; external signed audit checkpoints and email SMTP verification are not implemented.",
  },
];

export function LandingPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="tv-grid-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4">
        <VaultDialBackdrop subtle />
        <div
          role="status"
          aria-live="polite"
          className="tv-card tv-vault-card relative z-10 px-6 py-4 text-sm font-medium text-slate-200"
        >
          Loading TrustVault…
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="tv-grid-bg relative flex min-h-screen flex-col overflow-x-clip text-slate-100">
      <a
        href="#landing-main"
        className="sr-only z-50 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>

      {/* Sticky Glass Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#05080D]/85 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[68px] max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link
            to="/"
            aria-label="TrustVault Home"
            className="inline-flex min-h-[44px] items-center rounded-xl px-1"
          >
            <TrustVaultLogo size="md" />
          </Link>

          <nav
            aria-label="Landing sections"
            className="hidden items-center gap-6 text-xs font-medium text-slate-300 md:flex"
          >
            <a
              href="#capabilities"
              className="inline-flex min-h-[40px] items-center rounded-lg px-2 transition hover:text-white"
            >
              Capabilities
            </a>
            <a
              href="#how-it-works"
              className="inline-flex min-h-[40px] items-center rounded-lg px-2 transition hover:text-white"
            >
              How Sharing Works
            </a>
            <a
              href="#security-scope"
              className="inline-flex min-h-[40px] items-center rounded-lg px-2 transition hover:text-white"
            >
              Security &amp; Limits
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link to="/login" className="tv-btn-secondary px-4 text-xs sm:text-sm">
              Sign In
            </Link>
            <Link to="/register" className="tv-btn-primary px-4 text-xs sm:text-sm">
              Create Account
            </Link>
          </div>
        </div>
      </header>

      <main id="landing-main" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-white/[0.06]">
          <VaultDialBackdrop subtle />

          <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
            <div className="min-w-0 space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Server-Enforced Document Vault</span>
              </div>

              <h1 className="text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-5xl">
                Confidential Document Sharing.{" "}
                <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
                  Server-Enforced Control.
                </span>
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Store sensitive files privately in MongoDB GridFS with zero public URLs. Grant granular view or download permissions per user, revoke access immediately on the server, and inspect a SHA-256 hash-chained audit trail.
              </p>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  to="/register"
                  className="tv-btn-primary px-6 py-3 text-sm"
                >
                  Create Account
                </Link>
                <Link
                  to="/login"
                  className="tv-btn-secondary px-6 py-3 text-sm"
                >
                  Sign In to Vault
                </Link>
              </div>

              <ul
                aria-label="Implemented architecture properties"
                className="flex flex-wrap gap-x-5 gap-y-2 border-t border-white/[0.08] pt-5 text-xs font-medium text-slate-300"
              >
                <li className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-emerald-400" />
                  Private MongoDB GridFS
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  HttpOnly Cookie Sessions
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-emerald-400" />
                  SHA-256 Hash Chain
                </li>
              </ul>
            </div>

            {/* Desktop-Style Workspace Showcase Preview */}
            <div className="min-w-0 lg:col-span-6">
              <div
                aria-label="Illustrative preview of TrustVault workspace controls"
                className="tv-card tv-vault-card p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]"
                    />
                    <span className="truncate font-mono text-[11px] text-slate-300">
                      Illustrative Preview · /api/documents/:id/preview
                    </span>
                  </div>
                  <span className="shrink-0 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    Live MongoDB Check
                  </span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-12">
                  {/* Document Stream Preview Card */}
                  <div className="rounded-xl border border-white/10 bg-[#070C14]/90 p-4 sm:col-span-7">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-400/30 bg-rose-500/10 text-rose-300">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">
                          Board_Financial_Brief.pdf
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Inline server stream · No public URL
                        </p>
                      </div>
                    </div>

                    <div
                      aria-hidden="true"
                      className="mt-4 space-y-2 rounded-lg border border-white/[0.06] bg-white/[0.03] p-3"
                    >
                      <div className="h-2 w-2/5 rounded bg-slate-600/80" />
                      <div className="h-2 w-full rounded bg-slate-700/60" />
                      <div className="h-2 w-5/6 rounded bg-slate-700/60" />
                      <div className="h-2 w-3/4 rounded bg-slate-700/60" />
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>SHA-256 verified</span>
                      <span className="text-emerald-300 font-medium">
                        nosniff inline
                      </span>
                    </div>
                  </div>

                  {/* Recipient Permissions Card */}
                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#070C14]/90 p-3.5 sm:col-span-5">
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        Share Controls
                      </p>

                      <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-2.5">
                        <p className="truncate text-xs font-semibold text-white">
                          Maya Lin
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          maya@example.com
                        </p>
                        <span className="mt-1.5 inline-flex rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300 ring-1 ring-inset ring-sky-400/25">
                          View Only
                        </span>
                      </div>

                      <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                        <p className="truncate text-xs font-semibold text-slate-200">
                          David Park
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300 ring-1 ring-inset ring-rose-400/25">
                          <UserX className="h-3 w-3" />
                          Revoked · 403 Next Call
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-2 text-[11px] font-medium text-emerald-200">
                      Revocation takes effect on the next HTTP request.
                    </div>
                  </div>
                </div>

                {/* Linked Audit Snapshot */}
                <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#060A11]/90 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-slate-200">
                      #42 · DOCUMENT_SHARE · SHARE_REVOKE
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                      SHA-256 Linked
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Column Capability Strip */}
        <section
          id="capabilities"
          className="border-b border-white/[0.06] py-12 sm:py-14"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                Core Capabilities
              </h2>
              <p className="mt-1.5 text-sm text-slate-300">
                Server-side enforcement across every upload, share grant, preview stream, download, and audit event.
              </p>
            </div>

            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CAPABILITIES.map((item) => (
                <article key={item.num} className="tv-card p-5">
                  <span className="inline-flex rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                    {item.num}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {item.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How Sharing Works */}
        <section
          id="how-it-works"
          className="border-b border-white/[0.06] py-12 sm:py-14"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                How Access Control Works
              </h2>
              <p className="mt-1.5 text-sm text-slate-300">
                Files remain private by default until shared by the owner, and permissions stay live in MongoDB.
              </p>
            </div>

            <div className="mt-7 grid gap-4 md:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.step} className="tv-card p-5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
                        <Icon className="h-5 w-5" />
                      </div>
                      <p className="font-mono text-xs font-semibold text-emerald-300">
                        Step {item.step}
                      </p>
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security Scope & Honest Boundaries */}
        <section id="security-scope" className="py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                Security Scope &amp; Honest Boundaries
              </h2>
              <p className="mt-1.5 text-sm text-slate-300">
                Clear documentation of what the TrustVault backend enforces and what server-side access control cannot prevent.
              </p>
            </div>

            <div className="mt-7 grid gap-5 lg:grid-cols-2">
              <section className="tv-card border-emerald-400/20 p-5 sm:p-6">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Enforced on Every Server Request
                  </h3>
                </div>
                <ul className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {SERVER_ENFORCEMENTS.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="tv-card border-amber-400/20 p-5 sm:p-6">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="h-5 w-5 shrink-0 text-amber-300" />
                  <h3 className="text-sm font-semibold text-white">
                    What Server Access Control Cannot Prevent
                  </h3>
                </div>
                <div className="mt-4 space-y-3.5">
                  {HONEST_BOUNDARIES.map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5"
                    >
                      <p className="text-xs font-semibold text-amber-200 sm:text-sm">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.07] bg-[#04070B]/90 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <TrustVaultLogo size="sm" />
            <span className="text-xs text-slate-400">
              Confidential document sharing with private MongoDB GridFS &amp; audit chaining.
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <Link
              to="/login"
              className="inline-flex min-h-[40px] items-center text-slate-300 transition hover:text-white"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="inline-flex min-h-[40px] items-center text-emerald-300 transition hover:text-emerald-200"
            >
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
