import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ListChecks, CheckCircle2, XCircle, RefreshCw, Trophy, Sparkles } from "lucide-react";
import {
  companyTestService,
  CompanyTestStartResult,
  CompanyTestSubmitResult,
} from "../../services/voice-exam.service";
import Skeleton from "../../components/ui/Skeleton";

type Phase = "loading" | "ready" | "submitted" | "error";

const CompanyTestPage: React.FC = () => {
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>("loading");
  const [errMsg, setErrMsg] = useState<string>("");

  const [test, setTest] = useState<CompanyTestStartResult | null>(null);
  const [answers, setAnswers] = useState<number[]>([]); // har savolga belgilangan shuffled idx (0-3); -1 = belgilamadi
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [result, setResult] = useState<CompanyTestSubmitResult | null>(null);

  const startTest = async (retryAttemptId?: string) => {
    setPhase("loading");
    setErrMsg("");
    setResult(null);
    try {
      const r = retryAttemptId
        ? await companyTestService.retryWrong(retryAttemptId)
        : await companyTestService.start();
      setTest(r);
      setAnswers(new Array(r.total).fill(-1));
      setPhase("ready");
    } catch (e: any) {
      setErrMsg(e?.response?.data?.error || "Test ochishda xatolik");
      setPhase("error");
    }
  };

  useEffect(() => {
    startTest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allAnswered = useMemo(() => answers.length > 0 && answers.every((a) => a >= 0), [answers]);

  const submit = async () => {
    if (!test || !allAnswered) return;
    setSubmitting(true);
    try {
      const r = await companyTestService.submit(test.attemptId, answers);
      setResult(r);
      setPhase("submitted");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      setErrMsg(e?.response?.data?.error || "Yuborishda xatolik");
    } finally {
      setSubmitting(false);
    }
  };

  if (phase === "loading") {
    return (
      <div className="max-w-3xl mx-auto p-4 md:p-6 space-y-4">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
        <div className="space-y-3 mt-6">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 w-full" rounded="xl" />
          ))}
        </div>
        <p className="text-xs text-center text-secondary mt-4">
          Test savollari tayyorlanmoqda... (birinchi marta ~10 soniya)
        </p>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="max-w-3xl mx-auto p-4 md:p-6">
        <button
          onClick={() => navigate("/exam")}
          className="inline-flex items-center gap-2 text-sm mb-4 transition-opacity hover:opacity-70"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowLeft size={16} /> Orqaga
        </button>
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-6 text-center">
          <XCircle size={32} className="mx-auto mb-2 text-red-500" />
          <p className="text-sm" style={{ color: "var(--text-primary)" }}>
            {errMsg}
          </p>
          <button
            onClick={() => startTest()}
            className="mt-4 px-4 py-2 rounded-lg text-sm font-medium bg-accent !text-white hover:opacity-90"
          >
            Qayta urinish
          </button>
        </div>
      </div>
    );
  }

  // Submitted view
  if (phase === "submitted" && result && test) {
    const passColor = result.passed ? "#10b981" : "#ef4444";
    return (
      <div className="max-w-3xl mx-auto p-4 md:p-6">
        <button
          onClick={() => navigate("/exam")}
          className="inline-flex items-center gap-2 text-sm mb-4 transition-opacity hover:opacity-70"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowLeft size={16} /> Imtihonga qaytish
        </button>

        {/* Score banner */}
        <div
          className="rounded-2xl p-5 md:p-6 mb-6 border-2"
          style={{
            borderColor: passColor,
            background: result.passed
              ? "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)"
              : "linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)",
          }}
        >
          <div className="flex items-start gap-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: passColor, color: "#fff" }}
            >
              {result.passed ? <Trophy size={28} /> : <XCircle size={28} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2 mb-1 flex-wrap">
                <span className="text-3xl md:text-4xl font-black" style={{ color: passColor }}>
                  {result.score}%
                </span>
                <span className="text-xs uppercase tracking-wider font-bold" style={{ color: passColor }}>
                  {result.passed ? "O'tdingiz" : "O'ta olmadi"}
                </span>
              </div>
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                {result.correctCount}/{result.total} to'g'ri · pass: {result.passScore}%
                {!result.passed && " — qaytadan urinishingiz kerak"}
              </p>
            </div>
          </div>
        </div>

        {/* Per-question review */}
        <div className="space-y-3 mb-6">
          {test.questions.map((q, i) => {
            const pq = result.perQuestion[i];
            const userIdx = answers[i];
            const correctIdx = pq.correctShuffledIdx;
            return (
              <div
                key={i}
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--color-card-bg)",
                  borderColor: pq.correct ? "#10b98155" : "#ef444455",
                }}
              >
                <div className="flex items-start gap-2 mb-2">
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5"
                    style={{
                      backgroundColor: pq.correct ? "#10b98115" : "#ef444415",
                      color: pq.correct ? "#10b981" : "#ef4444",
                    }}
                  >
                    {i + 1}. {pq.correct ? "✓ To'g'ri" : "✗ Xato"}
                  </span>
                </div>
                <p className="font-medium text-sm mb-3" style={{ color: "var(--text-primary)" }}>
                  {q.q}
                </p>
                <div className="space-y-1.5 mb-3">
                  {q.options.map((opt, j) => {
                    const isUser = userIdx === j;
                    const isCorrect = correctIdx === j;
                    let bg = "transparent";
                    let border = "var(--color-border)";
                    let icon: React.ReactNode = null;
                    if (isCorrect) {
                      bg = "#10b98110";
                      border = "#10b981";
                      icon = <CheckCircle2 size={14} className="text-green-600" />;
                    } else if (isUser && !pq.correct) {
                      bg = "#ef444410";
                      border = "#ef4444";
                      icon = <XCircle size={14} className="text-red-500" />;
                    }
                    return (
                      <div
                        key={j}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg border text-sm"
                        style={{ backgroundColor: bg, borderColor: border, color: "var(--text-primary)" }}
                      >
                        <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                          {String.fromCharCode(65 + j)}.
                        </span>
                        <span className="flex-1">{opt}</span>
                        {icon}
                      </div>
                    );
                  })}
                </div>
                <div
                  className="rounded-lg p-2.5 text-xs"
                  style={{ backgroundColor: "var(--color-primary-bg)", color: "var(--text-secondary)" }}
                >
                  <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                    💡 Izoh:
                  </span>{" "}
                  {pq.explanation}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom actions */}
        <div className="flex flex-col sm:flex-row gap-2 sticky bottom-4">
          {!result.passed && result.wrongQuestionIndices.length > 0 && (
            <button
              onClick={() => startTest(test.attemptId)}
              className="flex-1 py-3 rounded-xl text-sm font-semibold bg-amber-500 !text-white hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
            >
              <RefreshCw size={16} /> Faqat xatolarni qaytadan ({result.wrongQuestionIndices.length})
            </button>
          )}
          <button
            onClick={() => startTest()}
            className="flex-1 py-3 rounded-xl text-sm font-semibold border border-border hover:opacity-80 transition-opacity flex items-center justify-center gap-2"
            style={{ color: "var(--text-primary)" }}
          >
            <Sparkles size={16} /> Yangi test boshlash
          </button>
          <button
            onClick={() => navigate("/exam")}
            className="flex-1 py-3 rounded-xl text-sm font-semibold bg-accent !text-white hover:opacity-90 transition-opacity"
          >
            Tugatish
          </button>
        </div>
      </div>
    );
  }

  // Active test
  if (!test) return null;
  const answeredCount = answers.filter((a) => a >= 0).length;

  return (
    <div className="max-w-3xl mx-auto p-4 md:p-6 pb-24">
      <button
        onClick={() => {
          if (window.confirm("Test bekor qilinsinmi? Javoblar saqlanmaydi.")) navigate("/exam");
        }}
        className="inline-flex items-center gap-2 text-sm mb-3 transition-opacity hover:opacity-70"
        style={{ color: "var(--text-secondary)" }}
      >
        <ArrowLeft size={16} /> Orqaga
      </button>

      {/* Header */}
      <div
        className="rounded-2xl p-4 md:p-5 mb-5 border-2"
        style={{
          borderColor: "#8b5cf6",
          background: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)",
        }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: "#8b5cf6", color: "#fff" }}
          >
            <ListChecks size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-lg" style={{ color: "#5b21b6" }}>
              Kompaniya testi {test.isRetry && "(xatolarni qaytadan)"}
            </h1>
            <p className="text-xs" style={{ color: "#6d28d9" }}>
              {test.total} ta savol · pass: {test.passScore}% · har birida bitta to'g'ri javob
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-xs font-semibold" style={{ color: "#6d28d9" }}>
              {answeredCount}/{test.total}
            </div>
            <div className="text-[10px]" style={{ color: "#8b5cf6" }}>
              javob berildi
            </div>
          </div>
        </div>
        {/* Progress bar */}
        <div className="mt-3 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "#ddd6fe" }}>
          <div
            className="h-full transition-all"
            style={{
              width: `${(answeredCount / Math.max(1, test.total)) * 100}%`,
              backgroundColor: "#8b5cf6",
            }}
          />
        </div>
      </div>

      {/* Questions */}
      <div className="space-y-3">
        {test.questions.map((q, i) => (
          <div
            key={i}
            className="rounded-xl border p-4"
            style={{ backgroundColor: "var(--color-card-bg)", borderColor: "var(--color-border)" }}
          >
            <div className="flex items-start gap-2 mb-3">
              <span
                className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5"
                style={{ backgroundColor: "#8b5cf615", color: "#8b5cf6" }}
              >
                {i + 1}/{test.total}
              </span>
              {q.topic && (
                <span
                  className="text-[10px] font-medium px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5"
                  style={{ backgroundColor: "var(--color-primary-bg)", color: "var(--text-secondary)" }}
                >
                  {q.topic}
                </span>
              )}
            </div>
            <p className="font-medium text-sm md:text-base mb-3" style={{ color: "var(--text-primary)" }}>
              {q.q}
            </p>
            <div className="space-y-2">
              {q.options.map((opt, j) => {
                const selected = answers[i] === j;
                return (
                  <button
                    key={j}
                    onClick={() => setAnswers((prev) => prev.map((a, k) => (k === i ? j : a)))}
                    className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg border-2 transition-all"
                    style={{
                      backgroundColor: selected ? "#8b5cf615" : "var(--color-card-bg)",
                      borderColor: selected ? "#8b5cf6" : "var(--color-border)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 border-2"
                      style={{
                        backgroundColor: selected ? "#8b5cf6" : "transparent",
                        borderColor: selected ? "#8b5cf6" : "var(--color-border)",
                        color: selected ? "#fff" : "var(--text-secondary)",
                      }}
                    >
                      {String.fromCharCode(65 + j)}
                    </span>
                    <span className="text-sm flex-1">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Submit bar */}
      <div className="fixed bottom-0 left-0 right-0 p-3 border-t" style={{
        backgroundColor: "var(--color-card-bg)",
        borderColor: "var(--color-border)",
        boxShadow: "0 -4px 12px rgba(0,0,0,0.05)",
      }}>
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <div className="flex-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            {!allAnswered ? `${test.total - answeredCount} ta savol qoldi` : "Hammasi javoblandi ✓"}
          </div>
          <button
            onClick={submit}
            disabled={!allAnswered || submitting}
            className="px-6 py-3 rounded-xl text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: allAnswered && !submitting ? "linear-gradient(135deg, #8b5cf6, #6d28d9)" : "var(--color-border)",
              color: "#fff",
            }}
          >
            {submitting ? "Yuborilmoqda..." : "Yuborish"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CompanyTestPage;
