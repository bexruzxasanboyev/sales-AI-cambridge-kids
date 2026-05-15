import api from "./api";
import { AuthResponse, ApiResponse } from "../types";

// EDIT-042 — 2FA login javobi (oddiy login token o'rniga kelishi mumkin)
export interface TwoFactorLoginPending {
  requiresTwoFactor: true;
  pendingToken: string;
  userType: "company" | "manager";
  method: "totp" | "email";
}
export type LoginResponse = AuthResponse | TwoFactorLoginPending;

export const isTwoFactorPending = (
  resp: LoginResponse
): resp is TwoFactorLoginPending =>
  (resp as TwoFactorLoginPending).requiresTwoFactor === true;

// EDIT-042 — 2FA setup javobi (QR code uchun)
export interface TwoFactorSetupResponse {
  secret: string; // Manual kiritish uchun
  otpauthUrl: string; // QR code (chrome.qrserver yoki Google Chart orqali)
  backupCodes: string[]; // Bir martalik emergency code'lar
  label: string;
  issuer: string;
}

// EDIT-042 — 2FA holatini olish
export interface TwoFactorStatus {
  enabled: boolean;
  method: "totp" | "email" | null;
  hasBackupCodes: boolean;
  backupCodesCount: number;
  lastUsedAt: string | null;
}

export const authService = {
  async login(username: string, password: string): Promise<LoginResponse> {
    const { data } = await api.post<ApiResponse<LoginResponse>>("/auth/login", {
      username,
      password,
    });
    return data.data;
  },

  async getMe(): Promise<any> {
    const { data } = await api.get<ApiResponse<any>>("/auth/me");
    return data.data;
  },

  // EDIT-042 — 2FA login step 2 (pending token + TOTP/backup code → JWT)
  async twoFactorLoginVerify(
    pendingToken: string,
    code: string
  ): Promise<AuthResponse> {
    const { data } = await api.post<ApiResponse<AuthResponse>>(
      "/auth/2fa/login-verify",
      { pendingToken, code }
    );
    return data.data;
  },

  // EDIT-042 — Profilda 2FA holatini olish
  async twoFactorStatus(): Promise<TwoFactorStatus> {
    const { data } = await api.get<ApiResponse<TwoFactorStatus>>(
      "/auth/2fa/status"
    );
    return data.data;
  },

  // EDIT-042 — 2FA setup boshlash (yangi secret, QR url)
  async twoFactorSetup(): Promise<TwoFactorSetupResponse> {
    const { data } = await api.post<ApiResponse<TwoFactorSetupResponse>>(
      "/auth/2fa/setup",
      {}
    );
    return data.data;
  },

  // EDIT-042 — Setup'dagi kodni tasdiqlash (enabled=true qiladi)
  async twoFactorVerify(code: string): Promise<{ enabled: boolean }> {
    const { data } = await api.post<ApiResponse<{ enabled: boolean }>>(
      "/auth/2fa/verify",
      { code }
    );
    return data.data;
  },

  // EDIT-042 — 2FA'ni o'chirish (parol bilan tasdiqlanadi)
  async twoFactorDisable(password: string): Promise<{ enabled: boolean }> {
    const { data } = await api.post<ApiResponse<{ enabled: boolean }>>(
      "/auth/2fa/disable",
      { password }
    );
    return data.data;
  },
};
