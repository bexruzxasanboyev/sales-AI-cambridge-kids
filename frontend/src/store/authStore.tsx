import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { Company, ManagerUser, AuthResponse } from "../types";
import {
  authService,
  isTwoFactorPending,
  TwoFactorLoginPending,
} from "../services/auth.service";

// EDIT-042 — Login natijasi:
//   - undefined (yoki "ok") = ikkala faktorsiz, oddiy login muvaffaqiyatli
//   - TwoFactorLoginPending  = 2FA yoqilgan, frontend ikkinchi step ochishi kerak
export type LoginResult = { kind: "ok" } | { kind: "2fa"; pending: TwoFactorLoginPending };

interface AuthState {
  user: Company | null;
  managerUser: ManagerUser | null;
  userRole: "company" | "manager" | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  managerLogin: (email: string, password: string) => Promise<LoginResult>;
  // EDIT-042 — 2FA step 2 (login flowda)
  twoFactorComplete: (pendingToken: string, code: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<Company | null>(null);
  const [managerUser, setManagerUser] = useState<ManagerUser | null>(null);
  const [userRole, setUserRole] = useState<"company" | "manager" | null>(
    localStorage.getItem("userRole") as "company" | "manager" | null
  );
  const [token, setToken] = useState<string | null>(
    localStorage.getItem("token")
  );
  const [isLoading, setIsLoading] = useState(true);

  const isAuthenticated = !!token && (!!user || !!managerUser);

  const checkAuth = useCallback(async () => {
    const storedToken = localStorage.getItem("token");
    if (!storedToken) {
      setIsLoading(false);
      return;
    }

    try {
      const meData = await authService.getMe();
      const meRole = (meData as any).role;
      if (meRole === "sotuvchi" || meRole === "rop" || meRole === "manager") {
        setManagerUser(meData as unknown as ManagerUser);
        setUserRole("manager");
      } else {
        setUser(meData as Company);
        setUserRole("company");
      }
      setToken(storedToken);
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("userRole");
      setUser(null);
      setManagerUser(null);
      setUserRole(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Login muvaffaqiyatli javobini ishlatish (token + user) — login va 2FA verify
  // ikkalasidan kelishi mumkin.
  const applyAuthResponse = (result: AuthResponse) => {
    localStorage.setItem("token", result.token);
    localStorage.setItem("userRole", result.role);

    if (result.role === "manager" && result.user) {
      localStorage.setItem("user", JSON.stringify(result.user));
      setManagerUser(result.user);
      setUserRole("manager");
    } else if (result.company) {
      localStorage.setItem("user", JSON.stringify(result.company));
      setUser(result.company);
      setUserRole("company");
    }
    setToken(result.token);
  };

  const login = async (
    username: string,
    password: string
  ): Promise<LoginResult> => {
    const result = await authService.login(username, password);
    // EDIT-042 — agar 2FA yoqilgan bo'lsa, frontend ikkinchi step ochadi
    if (isTwoFactorPending(result)) {
      return { kind: "2fa", pending: result };
    }
    applyAuthResponse(result as AuthResponse);
    return { kind: "ok" };
  };

  const managerLogin = async (
    username: string,
    password: string
  ): Promise<LoginResult> => {
    return login(username, password);
  };

  // EDIT-042 — Pending token + TOTP/backup code → JWT
  const twoFactorComplete = async (pendingToken: string, code: string) => {
    const result = await authService.twoFactorLoginVerify(pendingToken, code);
    applyAuthResponse(result);
  };

  const register = async (_name: string, _username: string, _password: string) => {
    throw new Error("Ro'yxatdan o'tish o'chirilgan");
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("userRole");
    setToken(null);
    setUser(null);
    setManagerUser(null);
    setUserRole(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        managerUser,
        userRole,
        token,
        isAuthenticated,
        isLoading,
        login,
        managerLogin,
        twoFactorComplete,
        register,
        logout,
        checkAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthState => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
