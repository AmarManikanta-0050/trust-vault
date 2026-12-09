import { Link, Navigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function LandingPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#06090F] px-4">
        <div className="rounded-2xl border border-white/[0.1] bg-white/[0.04] px-6 py-4 text-sm font-medium text-slate-300 shadow-2xl shadow-black/50 backdrop-blur-2xl">
          Loading TrustVault…
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#06090F] px-4 py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-emerald-500/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-sky-500/15 blur-3xl"
      />

      <section className="relative z-10 w-full max-w-md rounded-3xl border border-white/[0.1] bg-white/[0.04] p-7 text-center shadow-2xl shadow-black/60 backdrop-blur-2xl sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300 shadow-lg shadow-emerald-950/50">
          <ShieldCheck className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          TrustVault
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          Confidential document sharing with server-enforced access control.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            to="/login"
            className="flex-1 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-[#06090F]"
          >
            Sign In
          </Link>
          <Link
            to="/register"
            className="flex-1 rounded-xl border border-white/15 bg-white/[0.05] px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:border-white/25 hover:bg-white/[0.1] focus:outline-none focus:ring-2 focus:ring-white/30 focus:ring-offset-2 focus:ring-offset-[#06090F]"
          >
            Create Account
          </Link>
        </div>
      </section>
    </main>
  );
}
