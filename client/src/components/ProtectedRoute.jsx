import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function ProtectedRoute({ requireAdmin = false }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#06090F] px-4">
        <div className="rounded-2xl border border-white/[0.1] bg-white/[0.04] px-6 py-4 text-sm font-medium text-slate-300 shadow-2xl shadow-black/50 backdrop-blur-xl">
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
