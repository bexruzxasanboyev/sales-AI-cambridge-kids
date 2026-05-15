import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ShieldCheck, KeyRound, ArrowLeft } from "lucide-react";
import { useAuth } from "../../store/authStore";
import { TwoFactorLoginPending } from "../../services/auth.service";
import Button from "../../components/ui/Button";

const LoginPage: React.FC = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  // EDIT-042 — 2FA step state. `pending` mavjud bo'lsa, ikkinchi step ko'rinadi.
  const [pending, setPending] = useState<TwoFactorLoginPending | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const { login, twoFactorComplete } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const result = await login(username, password);
      // EDIT-042 — 2FA yoqilgan bo'lsa, ikkinchi step ochiladi
      if (result.kind === "2fa") {
        setPending(result.pending);
        toast.success("Authenticator kodingizni kiriting");
      } else {
        toast.success("Xush kelibsiz!");
        navigate("/");
      }
    } catch (err) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || "Xatolik yuz berdi";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  // EDIT-042 — 2FA step 2 handler
  const handleTwoFactorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending) return;
    setLoading(true);
    try {
      await twoFactorComplete(pending.pendingToken, twoFactorCode.trim());
      toast.success("Xush kelibsiz!");
      navigate("/");
    } catch (err) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || "Kod noto'g'ri yoki muddati o'tgan";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  // EDIT-042 — Step 2 view (TOTP / backup code)
  if (pending) {
    return (
      <div className="min-h-screen bg-primary flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded-xl p-8 w-full max-w-md">
          <div className="text-center mb-6">
            <div
              className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-3"
              style={{
                background: "linear-gradient(135deg, rgba(59,94,245,0.2), rgba(168,85,247,0.15))",
                border: "1px solid rgba(59,94,245,0.35)",
              }}
            >
              <ShieldCheck size={26} style={{ color: "#3b5ef5" }} />
            </div>
            <h1 className="text-2xl font-bold text-accent">Ikki bosqichli kirish</h1>
            <p className="text-secondary mt-2 text-sm leading-relaxed">
              Telefoningizdagi Authenticator ilovasidan
              <br />
              6 raqamli kodni kiriting
            </p>
          </div>

          <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary mb-1.5">
                <KeyRound size={14} className="inline mr-1.5" />
                Kod (yoki backup code)
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                className="w-full px-4 py-3 bg-primary border border-border rounded-xl text-white placeholder-secondary focus:border-accent transition-colors text-center font-mono text-lg tracking-widest"
                placeholder="000000"
                maxLength={20}
                autoFocus
                required
              />
              <p className="mt-1.5 text-xs text-secondary opacity-70">
                Telefoningiz yo'qolsa, "XXXXX-XXXXX" formatdagi backup kodlardan birini kiriting
              </p>
            </div>

            <Button type="submit" loading={loading} className="w-full" size="lg">
              Tasdiqlash
            </Button>

            <button
              type="button"
              onClick={() => {
                setPending(null);
                setTwoFactorCode("");
              }}
              className="w-full flex items-center justify-center gap-1.5 text-sm transition-colors hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
            >
              <ArrowLeft size={14} />
              Ortga (boshqa hisob)
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-primary flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-xl p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-accent">SalesAI</h1>
          <p className="text-secondary mt-2">Hisobingizga kiring</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-secondary mb-1">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white placeholder-secondary focus:border-accent transition-colors"
              placeholder="Username kiriting"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary mb-1">
              Parol
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white placeholder-secondary focus:border-accent transition-colors"
              placeholder="••••••••"
              required
            />
          </div>

          <Button type="submit" loading={loading} className="w-full" size="lg">
            Kirish
          </Button>
        </form>

        {/* EDIT-031 — Profil-menejer chalkashlik hint.
            Bir nechta hisobi bo'lgan menejerlar uchun eslatma.
            Telefon orqali 2FA keyingi sprintda implement qilinadi. */}
        <div
          className="mt-6 pt-5 border-t text-xs text-center leading-relaxed"
          style={{
            borderColor: "var(--color-border)",
            color: "var(--text-secondary)",
          }}
        >
          <p>
            Agar boshqa hisobingiz ham bor bo'lsa,{" "}
            <strong style={{ color: "var(--text-primary)" }}>
              avval hozirgisidan chiqib
            </strong>{" "}
            keyin to'g'ri akkauntga kiring.
          </p>
          <p className="mt-1.5 opacity-70">
            Noto'g'ri kirilgan profil ostida boshqa menejerning suhbatlari
            ko'rinishi mumkin.
          </p>

          {/* EDIT-042 — 2FA mavjudligi haqida qisqa eslatma (alohida bloq). */}
          <div
            className="mt-4 pt-4 border-t flex items-center justify-center gap-1.5 text-[11px]"
            style={{ borderColor: "var(--color-border)" }}
          >
            <ShieldCheck size={12} style={{ color: "#3b5ef5" }} />
            <span>
              Profilingizdan{" "}
              <strong style={{ color: "var(--text-primary)" }}>
                ikki bosqichli kirish (2FA)
              </strong>{" "}
              yoqishingiz mumkin
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
