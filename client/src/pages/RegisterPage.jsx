import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { TrustVaultLogo } from "../components/TrustVaultLogo";
import { VaultDialBackdrop } from "../components/VaultDialBackdrop";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";

export function RegisterPage() {
  const { register, login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      setError("Password confirmation does not match.");
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      await login({
        identifier: form.email.trim(),
        password: form.password,
      });
      navigate("/dashboard");
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to complete registration."));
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
              Create your account
            </h1>
            <p className="mt-0.5 text-xs text-slate-300">
              Launch your private document workspace
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="register-full-name"
              className="block text-xs font-semibold text-slate-300"
            >
              Full Name
            </label>
            <input
              id="register-full-name"
              type="text"
              autoComplete="name"
              required
              value={form.fullName}
              onChange={handleChange("fullName")}
              placeholder="Alice Vance"
              className="tv-input mt-1.5"
            />
          </div>

          <div>
            <label
              htmlFor="register-username"
              className="block text-xs font-semibold text-slate-300"
            >
              Username
            </label>
            <input
              id="register-username"
              type="text"
              autoComplete="username"
              required
              value={form.username}
              onChange={handleChange("username")}
              placeholder="alice_vance"
              className="tv-input mt-1.5"
            />
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="block text-xs font-semibold text-slate-300"
            >
              Email Address
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={handleChange("email")}
              placeholder="alice@company.com"
              className="tv-input mt-1.5"
            />
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="block text-xs font-semibold text-slate-300"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={form.password}
                onChange={handleChange("password")}
                placeholder="At least 8 chars with letters & numbers"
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

          <div>
            <label
              htmlFor="register-confirm-password"
              className="block text-xs font-semibold text-slate-300"
            >
              Confirm Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="register-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={form.confirmPassword}
                onChange={handleChange("confirmPassword")}
                className="tv-input pr-11"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label="Toggle confirm password visibility"
                aria-pressed={showConfirmPassword}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
              >
                {showConfirmPassword ? (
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
            {submitting ? "Creating workspace…" : "Create Account"}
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
            to="/login"
            className="inline-flex min-h-[44px] items-center rounded-lg px-1 font-semibold text-emerald-300 transition hover:text-emerald-200"
          >
            Already have an account?
          </Link>
        </div>
      </div>
    </main>
  );
}
