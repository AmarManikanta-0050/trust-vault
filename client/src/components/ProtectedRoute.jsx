import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function ProtectedRoute({ requireAdmin = false }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="tv-grid-bg flex min-h-screen items-center justify-center px-4">
        <div
          role="status"
          aria-live="polite"
          className="tv-card px-6 py-4 text-sm font-medium text-slate-200"
        >
          Verifying session…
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
