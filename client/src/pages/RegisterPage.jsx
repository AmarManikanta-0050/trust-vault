import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#06090F] px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-0 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/[0.1] bg-white/[0.04] p-7 shadow-2xl shadow-black/60 backdrop-blur-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Create your TrustVault account
            </h1>
            <p className="text-xs text-slate-400">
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
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              required
              value={form.password}
              onChange={handleChange("password")}
              placeholder="At least 8 chars with letters & numbers"
              className="tv-input mt-1.5"
            />
          </div>

          <div>
            <label
              htmlFor="register-confirm-password"
              className="block text-xs font-semibold text-slate-300"
            >
              Confirm Password
            </label>
            <input
              id="register-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={form.confirmPassword}
              onChange={handleChange("confirmPassword")}
              className="tv-input mt-1.5"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Creating workspace…" : "Create Account"}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-5 text-xs text-slate-400">
          <Link to="/" className="transition hover:text-white">
            ← Back to home
          </Link>
          <Link
            to="/login"
            className="font-semibold text-emerald-300 transition hover:text-emerald-200"
          >
            Already have an account?
          </Link>
        </div>
      </div>
    </div>
  );
}
