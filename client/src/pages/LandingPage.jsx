import { Link } from "react-router-dom";
import {
  FileLock2,
  History,
  LockKeyhole,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const GUARANTEES = [
  {
    code: "G1",
    title: "Unauthorized Access Blocked",
    description:
      "Private MongoDB GridFS storage with server-verified sessions and live permission checks. Zero public file URLs.",
    icon: LockKeyhole,
  },
  {
    code: "G2",
    title: "Immediate Revocation",
    description:
      "Revoked shares and disabled sessions take effect on the very next HTTP request—never cached in JWTs.",
    icon: ShieldCheck,
  },
  {
    code: "G3",
    title: "Granular Permission Enforcement",
    description:
      "View-only recipients stream safe previews without ever unlocking original raw file downloads.",
    icon: FileLock2,
  },
  {
    code: "G4",
    title: "Owner-Only Governance",
    description:
      "Sharing, permission updates, revocation, and soft deletion are strictly bound to verified document owners.",
    icon: UserCheck,
  },
  {
    code: "G5",
    title: "Tamper-Evident Audit Trail",
    description:
      "Every action and denied access attempt is SHA-256 hash-chained and verifiable end to end.",
    icon: History,
  },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              TrustVault
            </span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Open Vault Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-200">
            Zero-Trust Document Sharing · MERN + MongoDB GridFS
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Confidential document sharing enforced at every backend boundary.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            TrustVault pairs private MongoDB GridFS storage with revocable
            database-backed sessions, server-enforced view/download controls,
            instant revocation, and a cryptographically hash-chained audit trail.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to={user ? "/dashboard" : "/register"}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              {user ? "Go to Dashboard" : "Get Started"}
            </Link>
            {!user && (
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
              >
                Sign In to Existing Vault
              </Link>
            )}
          </div>
        </div>

        <section className="mt-14">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Core Security Guarantees (G1–G5)
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {GUARANTEES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.code}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {item.code}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        TrustVault · Backend-enforced access control &amp; tamper-evident audit logging
      </footer>
    </div>
  );
}
