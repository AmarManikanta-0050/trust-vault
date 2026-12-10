import { Link, Navigate } from "react-router-dom";
import { TrustVaultLogo } from "../components/TrustVaultLogo";
import { VaultDialBackdrop } from "../components/VaultDialBackdrop";
import { useAuth } from "../context/AuthContext";

export function LandingPage() {
  const { user } = useAuth();

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <main className="tv-grid-bg relative flex min-h-screen items-center justify-center overflow-x-clip overflow-y-auto px-4 py-8">
      <VaultDialBackdrop />

      <section className="tv-card tv-vault-card relative z-10 w-full max-w-[440px] min-w-0 p-7 text-center sm:px-10 sm:py-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-emerald-400/[0.11] blur-2xl"
        />

        <h1 className="relative flex justify-center">
          <TrustVaultLogo size="lg" stacked />
        </h1>

        <p className="relative mx-auto mt-4 max-w-[330px] text-sm leading-relaxed text-slate-300 sm:text-[15px]">
          Confidential Document Sharing With Server-Enforced Access Control.
        </p>

        <div className="relative mt-7 flex flex-col gap-3 sm:flex-row sm:gap-3.5">
          <Link
            to="/login"
            className="tv-btn-primary flex-1 py-3 text-sm"
          >
            Sign In
          </Link>
          <Link
            to="/register"
            className="tv-btn-secondary flex-1 py-3 text-sm"
          >
            Create Account
          </Link>
        </div>
      </section>
    </main>
  );
}
