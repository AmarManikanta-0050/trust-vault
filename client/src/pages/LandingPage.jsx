import { Link, Navigate } from "react-router-dom";
import { TrustVaultLogo } from "../components/TrustVaultLogo";
import { useAuth } from "../context/AuthContext";

export function LandingPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="tv-grid-bg flex min-h-screen items-center justify-center px-4">
        <div className="tv-card px-6 py-4 text-sm font-medium text-slate-300">
          Loading TrustVault…
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <main className="tv-grid-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8">
      <section className="tv-card relative z-10 w-full max-w-md p-7 text-center sm:p-10">
        <h1 className="flex justify-center">
          <TrustVaultLogo size="lg" stacked />
        </h1>

        <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
          Confidential document sharing with server-enforced access control.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            to="/login"
            className="tv-btn-primary flex-1 py-3 text-sm"
          >
            Sign In
          </Link>
          <Link
            to="/register"
            className="flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:border-white/25 hover:bg-white/[0.09] focus:outline-none focus:ring-2 focus:ring-white/30 focus:ring-offset-2 focus:ring-offset-[#05080D]"
          >
            Create Account
          </Link>
        </div>
      </section>
    </main>
  );
}
