import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  ShieldCheck,
  ShieldOff,
  KeyRound,
  Copy,
  Check,
  AlertTriangle,
  Smartphone,
  QrCode,
  Loader2,
} from "lucide-react";
import Button from "../../../components/ui/Button";
import {
  authService,
  TwoFactorSetupResponse,
} from "../../../services/auth.service";

/**
 * EDIT-042 — 2FA sozlash tab.
 *
 * Holatlar:
 *  1. `enabled=false`, setup boshlanmagan → "Yoqish" tugmasi
 *  2. Setup ishga tushdi (secret + otpauthUrl + backup codes ko'rinadi)
 *     → foydalanuvchi QR ni skanerlaydi va kodni kiritadi
 *  3. `enabled=true` → "O'chirish" + holat ko'rsatiladi
 */
const TwoFactorTab: React.FC = () => {
  const queryClient = useQueryClient();
  const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedBackup, setCopiedBackup] = useState(false);

  // 2FA holati
  const { data: status, isLoading } = useQuery({
    queryKey: ["two-factor-status"],
    queryFn: () => authService.twoFactorStatus(),
  });

  // Setup boshlash (yangi secret + QR url)
  const setupMutation = useMutation({
    mutationFn: () => authService.twoFactorSetup(),
    onSuccess: (data) => {
      setSetupData(data);
      toast.success("Authenticator ilovasida QR'ni skanerlang");
    },
    onError: () => toast.error("Setup boshlashda xatolik"),
  });

  // Setup'ni tasdiqlash (kod kiritildi → enabled=true)
  const verifyMutation = useMutation({
    mutationFn: (code: string) => authService.twoFactorVerify(code),
    onSuccess: () => {
      toast.success("2FA muvaffaqiyatli yoqildi");
      setSetupData(null);
      setVerifyCode("");
      queryClient.invalidateQueries({ queryKey: ["two-factor-status"] });
    },
    onError: (err: unknown) => {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || "Kod noto'g'ri";
      toast.error(message);
    },
  });

  // O'chirish (parol bilan)
  const disableMutation = useMutation({
    mutationFn: (password: string) => authService.twoFactorDisable(password),
    onSuccess: () => {
      toast.success("2FA o'chirildi");
      setConfirmDisable(false);
      setDisablePassword("");
      queryClient.invalidateQueries({ queryKey: ["two-factor-status"] });
    },
    onError: (err: unknown) => {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || "Parol noto'g'ri";
      toast.error(message);
    },
  });

  const copyToClipboard = async (
    text: string,
    setFlag: (b: boolean) => void
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      setTimeout(() => setFlag(false), 1500);
    } catch {
      toast.error("Nusxalashda xatolik");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="animate-spin" size={20} style={{ color: "#3b5ef5" }} />
      </div>
    );
  }

  // Setup oqimida (QR ko'rinadi, foydalanuvchi kodni kiritmoqda)
  if (setupData) {
    // Google Chart API ishlatamiz QR rasm uchun (tashqi paket o'rnatish shart emas).
    // Alternativ: chrome.qrserver.com, yoki frontend'da qrcode paket.
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(setupData.otpauthUrl)}&bgcolor=ffffff&color=000000&margin=8`;

    return (
      <div className="space-y-6 max-w-2xl">
        <div
          className="rounded-2xl p-6 border"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <h2 className="text-xl font-bold mb-2 flex items-center gap-2">
            <Smartphone size={20} style={{ color: "#3b5ef5" }} />
            Authenticator ilovasini ulang
          </h2>
          <p className="text-sm text-secondary mb-5 leading-relaxed">
            Telefoningizga{" "}
            <strong className="text-primary">Google Authenticator</strong>,{" "}
            <strong className="text-primary">Authy</strong> yoki{" "}
            <strong className="text-primary">1Password</strong> ilovasini
            o'rnating. QR kodni skanerlang yoki secret'ni qo'lda kiriting.
          </p>

          {/* QR code rasm — Google Chart API'dan */}
          <div className="flex flex-col items-center gap-3 mb-5">
            <div
              className="bg-white p-3 rounded-2xl"
              style={{ border: "1px solid var(--color-border)" }}
            >
              <img
                src={qrUrl}
                alt="2FA QR code"
                width={240}
                height={240}
                className="block"
              />
            </div>
            <div className="text-xs flex items-center gap-1.5 text-secondary">
              <QrCode size={12} /> QR'ni Authenticator ilovasida skanerlang
            </div>
          </div>

          {/* Manual secret ko'rsatish */}
          <div className="mb-5">
            <label className="block text-sm font-medium text-secondary mb-1.5">
              Yoki secret'ni qo'lda kiriting:
            </label>
            <div
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl border"
              style={{
                backgroundColor: "var(--color-bg)",
                borderColor: "var(--color-border)",
              }}
            >
              <code className="flex-1 font-mono text-sm tracking-wider break-all text-primary">
                {setupData.secret}
              </code>
              <button
                onClick={() => copyToClipboard(setupData.secret, setCopiedSecret)}
                className="flex-shrink-0 p-1.5 rounded-lg transition-colors hover:bg-white/5"
                style={{ color: "var(--text-secondary)" }}
                title="Nusxalash"
              >
                {copiedSecret ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>

          {/* Backup kodlar — saqlash uchun */}
          <div
            className="mb-5 rounded-xl p-4"
            style={{
              backgroundColor: "rgba(234,179,8,0.08)",
              border: "1px solid rgba(234,179,8,0.25)",
            }}
          >
            <div className="flex items-start gap-2 mb-3">
              <AlertTriangle
                size={16}
                className="flex-shrink-0 mt-0.5"
                style={{ color: "#eab308" }}
              />
              <div className="text-xs leading-relaxed" style={{ color: "#eab308" }}>
                <strong>Backup kodlar (bir martalik).</strong> Telefoningiz
                yo'qolsa, shu kodlardan birini kiritib kira olasiz. Saqlab
                qo'ying — bu kodlar bir marta ko'rsatiladi.
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2 font-mono text-xs">
              {setupData.backupCodes.map((c) => (
                <div
                  key={c}
                  className="px-2 py-1.5 rounded-lg text-center"
                  style={{
                    backgroundColor: "var(--color-bg)",
                    border: "1px solid var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  {c}
                </div>
              ))}
            </div>
            <button
              onClick={() =>
                copyToClipboard(setupData.backupCodes.join("\n"), setCopiedBackup)
              }
              className="text-xs font-semibold inline-flex items-center gap-1 transition-colors hover:opacity-80"
              style={{ color: "#eab308" }}
            >
              {copiedBackup ? <Check size={12} /> : <Copy size={12} />}
              Hammasini nusxalash
            </button>
          </div>

          {/* Kod tasdiqlash */}
          <div>
            <label className="block text-sm font-medium text-secondary mb-1.5">
              Authenticator'dan 6 raqamli kodni kiriting:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                className="flex-1 px-4 py-2.5 bg-primary border border-border rounded-xl text-white placeholder-secondary focus:border-accent transition-colors font-mono text-lg tracking-widest text-center"
                placeholder="000000"
                maxLength={6}
                autoFocus
              />
              <Button
                onClick={() => verifyMutation.mutate(verifyCode)}
                loading={verifyMutation.isPending}
                disabled={verifyCode.length !== 6}
              >
                Tasdiqlash
              </Button>
            </div>
            <button
              type="button"
              onClick={() => {
                setSetupData(null);
                setVerifyCode("");
              }}
              className="mt-2 text-xs text-secondary hover:underline"
            >
              Bekor qilish
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2FA yoqilgan holat
  if (status?.enabled) {
    return (
      <div className="space-y-4 max-w-2xl">
        <div
          className="rounded-2xl p-6 border"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "rgba(34,197,94,0.3)",
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center"
              style={{
                background:
                  "linear-gradient(135deg, rgba(34,197,94,0.18), rgba(34,197,94,0.08))",
                border: "1px solid rgba(34,197,94,0.3)",
              }}
            >
              <ShieldCheck size={22} style={{ color: "#22c55e" }} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold mb-1 text-primary">
                Ikki bosqichli kirish yoqilgan
              </h2>
              <p className="text-sm text-secondary leading-relaxed mb-3">
                Har safar kirishda Authenticator ilovangizdagi 6 raqamli kod
                so'raladi. Bu hisobingizni qo'shimcha himoya qiladi.
              </p>
              <div className="text-xs text-secondary space-y-1">
                <div>
                  <span className="opacity-70">Metod:</span>{" "}
                  <span className="font-semibold uppercase">
                    {status.method || "TOTP"}
                  </span>
                </div>
                <div>
                  <span className="opacity-70">Backup kodlar:</span>{" "}
                  <span className="font-semibold">
                    {status.backupCodesCount} ta qoldi
                  </span>
                </div>
                {status.lastUsedAt && (
                  <div>
                    <span className="opacity-70">Oxirgi marta:</span>{" "}
                    <span className="font-semibold">
                      {new Date(status.lastUsedAt).toLocaleDateString("uz-UZ", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* O'chirish */}
        <div
          className="rounded-2xl p-6 border"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <h3 className="text-base font-bold mb-2 flex items-center gap-2 text-primary">
            <ShieldOff size={16} style={{ color: "#ef4444" }} />
            2FA'ni o'chirish
          </h3>
          <p className="text-xs text-secondary mb-3 leading-relaxed">
            O'chirsangiz, hisobingiz faqat parol bilan kirishga ochiq bo'ladi.
            Bu xavfsizlik darajasini pasaytiradi.
          </p>
          {confirmDisable ? (
            <div className="space-y-2">
              <input
                type="password"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                placeholder="Parolingizni kiriting"
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white placeholder-secondary focus:border-accent transition-colors"
                autoFocus
              />
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => disableMutation.mutate(disablePassword)}
                  loading={disableMutation.isPending}
                  disabled={!disablePassword}
                >
                  O'chirishni tasdiqlash
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setConfirmDisable(false);
                    setDisablePassword("");
                  }}
                >
                  Bekor qilish
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmDisable(true)}
            >
              <ShieldOff size={14} />
              O'chirish
            </Button>
          )}
        </div>
      </div>
    );
  }

  // 2FA yoqilmagan
  return (
    <div className="space-y-4 max-w-2xl">
      <div
        className="rounded-2xl p-6 border"
        style={{
          backgroundColor: "var(--color-card-bg)",
          borderColor: "var(--color-border)",
        }}
      >
        <div className="flex items-start gap-3 mb-4">
          <div
            className="flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center"
            style={{
              background: "linear-gradient(135deg, rgba(59,94,245,0.18), rgba(168,85,247,0.12))",
              border: "1px solid rgba(59,94,245,0.3)",
            }}
          >
            <KeyRound size={22} style={{ color: "#3b5ef5" }} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold mb-1 text-primary">
              Ikki bosqichli kirish (2FA)
            </h2>
            <p className="text-sm text-secondary leading-relaxed">
              "2 ta parol qo'yib qo'yasiz" — hisobingizga kirishda parol bilan
              birga Authenticator ilovasidan 6 raqamli kod talab qilinadi.
              Parolingiz fosh bo'lsa ham, kod siz tomonidan bo'lmasdan kira
              olmaydi.
            </p>
          </div>
        </div>

        <div
          className="rounded-xl p-3 mb-4 text-xs leading-relaxed"
          style={{
            backgroundColor: "var(--color-bg)",
            color: "var(--text-secondary)",
          }}
        >
          <strong className="text-primary">Qo'shimcha himoya:</strong> Hisobingiz
          buzilganda ham, telefoningizdagi Authenticator ilovasiz hech kim
          kirolmaydi. Yo'qolgan telefon uchun{" "}
          <strong className="text-primary">backup kodlar</strong> ham beriladi.
        </div>

        <Button
          onClick={() => setupMutation.mutate()}
          loading={setupMutation.isPending}
        >
          <ShieldCheck size={16} />
          2FA yoqish
        </Button>
      </div>
    </div>
  );
};

export default TwoFactorTab;
