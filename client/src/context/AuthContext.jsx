import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { authApi } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await authApi.session();
      setUser(res?.data?.user || null);
    } catch (err) {
      if (err?.response?.status === 404) {
        try {
          const fallback = await authApi.me();
          setUser(fallback?.data?.user || null);
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener("trustvault:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("trustvault:unauthorized", handleUnauthorized);
    };
  }, []);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const loggedInUser = res?.data?.user || null;
    setUser(loggedInUser);
    return loggedInUser;
  };

  const register = async (payload) => {
    return authApi.register(payload);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
