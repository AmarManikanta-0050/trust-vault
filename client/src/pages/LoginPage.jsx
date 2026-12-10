import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { TrustVaultLogo } from "../components/TrustVaultLogo";
import { VaultDialBackdrop } from "../components/VaultDialBackdrop";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const registeredNotice =
    new URLSearchParams(location.search).get("registered") === "1";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!identifier.trim() || !password) {
      setError("Please enter your email or username and password.");
      return;
    }

    setSubmitting(true);
    try {
      await login({ identifier: identifier.trim(), password });
      navigate("/dashboard");
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to sign in."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="tv-grid-bg relative flex min-h-screen items-center justify-center overflow-x-clip px-4 py-10 sm:py-12">
      <VaultDialBackdrop subtle />
      <div className="tv-card tv-vault-card relative z-10 w-full max-w-md min-w-0 p-6 sm:p-8">
        <div className="flex flex-col gap-3">
          <TrustVaultLogo size="md" />
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Sign in to your workspace
            </h1>
            <p className="mt-0.5 text-xs text-slate-300">
              Access your private document workspace
            </p>
          </div>
        </div>

        {registeredNotice && (
          <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
            Account created successfully. You can sign in immediately.
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="identifier"
              className="block text-xs font-semibold text-slate-300"
            >
              Email or Username
            </label>
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="alice@company.com or alice"
              className="tv-input mt-1.5"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-semibold text-slate-300"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="tv-input pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label="Toggle password visibility"
                aria-pressed={showPassword}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="tv-btn-primary mt-2 w-full py-2.5 text-sm"
          >
            {submitting ? "Signing in…" : "Sign In"}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-4 text-xs text-slate-300">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-lg px-1 transition hover:text-white"
          >
            ← Back to home
          </Link>
          <Link
            to="/register"
            className="inline-flex min-h-[44px] items-center rounded-lg px-1 font-semibold text-emerald-300 transition hover:text-emerald-200"
          >
            Create account
          </Link>
        </div>
      </div>
    </main>
  );
}
