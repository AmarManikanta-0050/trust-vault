import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function ProtectedRoute({ requireAdmin = false }) {
  const { user, loading } = useAuth();
  const [slowNotice, setSlowNotice] = useState(false);

  useEffect(() => {
    if (!loading) {
      setSlowNotice(false);
      return undefined;
    }

    const timer = setTimeout(() => {
      setSlowNotice(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <div className="tv-grid-bg flex min-h-screen items-center justify-center px-4">
        <div
          role="status"
          aria-live="polite"
          className="tv-card max-w-sm px-6 py-4 text-center text-sm font-medium text-slate-200"
        >
          <p>Verifying session…</p>
          {slowNotice && (
            <p className="mt-1.5 text-xs font-normal text-slate-300">
              Waking the backend server; this can take a moment if the server was idle.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && user.accountRole !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
