import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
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
    <div className="tv-grid-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div className="tv-card relative z-10 w-full max-w-md p-7 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-400/10 text-emerald-300 shadow-[0_0_16px_-3px_rgba(52,211,153,0.45)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Sign in to TRUST<span className="text-emerald-400">VAULT</span>
            </h1>
            <p className="text-xs text-slate-400">Access your encrypted workspace</p>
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
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="tv-input mt-1.5"
            />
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

        <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-5 text-xs text-slate-400">
          <Link to="/" className="transition hover:text-white">
            ← Back to home
          </Link>
          <Link
            to="/register"
            className="font-semibold text-emerald-300 transition hover:text-emerald-200"
          >
            Create account
          </Link>
        </div>
      </div>
    </div>
  );
}
