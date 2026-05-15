import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Mic, MicOff, X, CheckCircle2, Loader2, Send, Trash2, AlertTriangle } from "lucide-react";
import { voiceExamService } from "../../services/voice-exam.service";

interface Message {
  role: "salesperson" | "client";
  text: string;
  ts: number;
}

function playAudioBase64(b64: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const audio = new Audio(`data:audio/mp3;base64,${b64}`);
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      audio.play().catch(() => resolve());
    } catch {
      resolve();
    }
  });
}

const ExamSessionPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [scenario, setScenario] = useState<{ name: string; difficulty: string } | null>(null);
  const [clientInfo, setClientInfo] = useState<{ name?: string | null; age?: number | null; gender?: "male" | "female" | null }>({});
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "ended">("loading");
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [confirmModal, setConfirmModal] = useState<"finish" | "abandon" | null>(null);
  const [isGrading, setIsGrading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [recordingDuration, setRecordingDuration] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartRef = useRef<number>(0);

  useEffect(() => {
    if (!id) return;
    const cached = sessionStorage.getItem(`exam-${id}`);
    if (cached) {
      const data = JSON.parse(cached);
      setScenario(data.scenario);
      setClientInfo({ name: data.clientName, age: data.clientAge, gender: data.clientGender });
      const initialMsg: Message = { role: "client", text: data.clientMessage, ts: Date.now() };
      setMessages([initialMsg]);
      setStatus("ready");
      setIsPlaying(true);
      playAudioBase64(data.audioBase64).then(() => setIsPlaying(false));
      sessionStorage.removeItem(`exam-${id}`);
    } else {
      voiceExamService.getResult(id).then((r: any) => {
        if (r.status === "completed") {
          navigate(`/exam/result/${id}`);
          return;
        }
        setMessages((r.messages || []) as Message[]);
        setClientInfo({ name: r.clientName, age: r.clientAge, gender: r.clientGender });
        setStatus("ready");
      }).catch(() => setStatus("ready"));
    }

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [id, navigate]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const MIN_RECORDING_SEC = 1; // minimal 1 sekund
  const MIN_BLOB_SIZE = 2000; // minimal 2KB (bo'sh audio ~1KB)

  // Toggle recording
  const toggleRecording = async () => {
    if (isRecording) {
      // Stop
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
      }
    } else {
      // Start
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm";
        const recorder = new MediaRecorder(stream, { mimeType: mime });
        chunksRef.current = [];

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: "audio/webm" });
          stream.getTracks().forEach((t) => t.stop());
          streamRef.current = null;

          // Haqiqiy vaqtni Date.now() bilan hisoblash (closure bug yo'q)
          const elapsedSec = Math.round((Date.now() - recordingStartRef.current) / 1000);

          if (elapsedSec < MIN_RECORDING_SEC) {
            setErrorMsg("Juda qisqa yozuv. Kamida 1 sekund gapiring.");
            setRecordingDuration(0);
            return;
          }
          if (blob.size < MIN_BLOB_SIZE) {
            setErrorMsg("Ovoz yozilmadi. Mikrofon ishlayotganini tekshiring.");
            setRecordingDuration(0);
            return;
          }
          setRecordedBlob(blob);
          setRecordingDuration(0);
        };

        recorder.start(250);
        mediaRecorderRef.current = recorder;
        setIsRecording(true);
        setRecordingDuration(0);
        recordingStartRef.current = Date.now();
        recordingTimerRef.current = setInterval(() => {
          setRecordingDuration((d) => d + 1);
        }, 1000);
      } catch (e: any) {
        setErrorMsg("Mikrofonga ruxsat berilmagan. Brauzer sozlamalarini tekshiring.");
      }
    }
  };

  // Send recorded audio
  const sendRecording = async () => {
    if (!id || !recordedBlob) return;
    try {
      setIsProcessing(true);
      setRecordedBlob(null);
      const resp = await voiceExamService.sendTurn(id, recordedBlob);

      const userMsg: Message = { role: "salesperson", text: resp.salespersonText, ts: Date.now() };
      const aiMsg: Message = { role: "client", text: resp.clientMessage, ts: Date.now() + 1 };
      setMessages((prev) => [...prev, userMsg, aiMsg]);

      setIsProcessing(false);
      setIsPlaying(true);
      await playAudioBase64(resp.audioBase64);
      setIsPlaying(false);
    } catch (e: any) {
      setIsProcessing(false);
      setErrorMsg(e?.response?.data?.error || "Turnda xatolik yuz berdi");
    }
  };

  // Cancel recording
  const cancelRecording = () => {
    setRecordedBlob(null);
  };

  const finishExam = async () => {
    if (!id) return;
    try {
      setConfirmModal(null);
      setIsGrading(true);
      await voiceExamService.finish(id);
      navigate(`/exam/result/${id}`);
    } catch (e: any) {
      setIsGrading(false);
      setStatus("ready");
      setErrorMsg(e?.response?.data?.error || "Yakunlashda xatolik");
    }
  };

  const abandonExam = async () => {
    if (!id) return;
    setConfirmModal(null);
    await voiceExamService.abandon(id).catch(() => {});
    navigate("/exam");
  };

  const canRecord = status === "ready" && !isProcessing && !isPlaying && !recordedBlob;
  const mySalespersonTurns = messages.filter((m) => m.role === "salesperson").length;

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--color-bg)" }}>
      {/* Header */}
      <header
        className="sticky top-0 z-10 border-b px-4 py-3 flex items-center justify-between"
        style={{ backgroundColor: "var(--color-card-bg)", borderColor: "var(--color-border)" }}
      >
        <button
          onClick={() => setConfirmModal("abandon")}
          className="p-2 rounded-lg text-secondary hover:opacity-70 transition-colors"
        >
          <X size={20} />
        </button>
        <div className="text-center">
          <div className="font-semibold text-sm">{scenario?.name || "Imtihon"}</div>
          <div className="text-xs text-secondary flex items-center justify-center gap-2">
            {clientInfo.name && (
              <span className="font-medium text-primary">
                {clientInfo.gender === "female" ? "👩" : "👨"} {clientInfo.name}
                {clientInfo.age ? `, ${clientInfo.age}` : ""}
              </span>
            )}
            <span>·</span>
            <span>{mySalespersonTurns} ta javob</span>
          </div>
        </div>
        <button
          onClick={() => setConfirmModal("finish")}
          disabled={mySalespersonTurns < 2 || isProcessing}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-green-500/10 text-green-500 hover:bg-green-500/20 disabled:opacity-40 transition-colors"
        >
          Yakunlash
        </button>
      </header>

      {/* Messages */}
      <main className="flex-1 overflow-y-auto p-4 space-y-3 max-w-2xl w-full mx-auto">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.role === "salesperson" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
                m.role === "salesperson"
                  ? "bg-accent text-white rounded-br-sm"
                  : "rounded-bl-sm"
              }`}
              style={m.role === "client" ? { backgroundColor: "var(--color-card-bg)", border: "1px solid var(--color-border)" } : {}}
            >
              <div className="text-[10px] opacity-70 mb-0.5">
                {m.role === "salesperson" ? "Siz" : "Mijoz"}
              </div>
              <div className="text-sm leading-relaxed">{m.text}</div>
            </div>
          </div>
        ))}
        {isProcessing && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-4 py-2.5 flex items-center gap-2" style={{ backgroundColor: "var(--color-card-bg)", border: "1px solid var(--color-border)" }}>
              <Loader2 size={14} className="animate-spin text-accent" />
              <span className="text-xs text-secondary">Ishlanyapti...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </main>

      {/* Grading Modal */}
      {isGrading && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="rounded-2xl shadow-xl max-w-sm w-full p-8 border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <div className="flex flex-col items-center text-center gap-4">
              <Loader2 size={40} className="animate-spin text-accent" />
              <h3 className="text-lg font-semibold">Tahlil qilinmoqda...</h3>
              <p className="text-sm text-secondary">AI suhbatingizni baholamoqda. Bu 10-20 sekund vaqt olishi mumkin.</p>
            </div>
          </div>
        </div>
      )}

      {/* Footer — mic / send / cancel */}
      <footer
        className="sticky bottom-0 border-t p-4"
        style={{ backgroundColor: "var(--color-card-bg)", borderColor: "var(--color-border)" }}
      >
        {isPlaying && (
          <div className="text-xs text-secondary flex items-center justify-center gap-2 mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
            Mijoz gapirayapti...
          </div>
        )}

        {/* Recorded — show send/cancel */}
        {recordedBlob ? (
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={cancelRecording}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-red-500 border border-red-500/30 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 size={16} />
              Bekor qilish
            </button>
            <button
              onClick={sendRecording}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-white bg-accent hover:opacity-90 transition-opacity"
            >
              <Send size={16} />
              Yuborish
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={canRecord || isRecording ? toggleRecording : undefined}
              disabled={!canRecord && !isRecording}
              className={`w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg ${
                isRecording
                  ? "bg-red-500 scale-110"
                  : canRecord
                  ? "bg-accent hover:scale-105"
                  : "bg-gray-400 cursor-not-allowed"
              }`}
            >
              {isRecording ? (
                <div className="flex flex-col items-center">
                  <MicOff size={22} className="text-white" />
                  <span className="text-[10px] text-white font-mono mt-0.5">
                    {Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, "0")}
                  </span>
                </div>
              ) : (
                <Mic size={28} className="text-white" />
              )}
            </button>
            <div className="text-xs text-secondary">
              {isRecording
                ? "Gapiring... to'xtatish uchun bosing"
                : canRecord
                ? "Bosing va gapiring"
                : isProcessing
                ? "Kuting..."
                : isPlaying
                ? "Mijoz javobini kuting"
                : "Kuting..."}
            </div>
          </div>
        )}
      </footer>

      {/* Confirm Modal */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="rounded-2xl shadow-xl max-w-sm w-full p-6 border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <div className="flex flex-col items-center text-center gap-3">
              {confirmModal === "finish" ? (
                <>
                  <div className="w-12 h-12 rounded-full bg-green-500/10 flex items-center justify-center">
                    <CheckCircle2 size={24} className="text-green-500" />
                  </div>
                  <h3 className="text-lg font-semibold">Imtihonni yakunlash</h3>
                  <p className="text-sm text-secondary">Natija AI tomonidan baholanadi</p>
                  <div className="flex gap-3 mt-2 w-full">
                    <button
                      onClick={() => setConfirmModal(null)}
                      className="flex-1 px-4 py-2 rounded-xl text-sm font-medium border border-border text-secondary hover:opacity-70 transition-colors"
                    >
                      Bekor qilish
                    </button>
                    <button
                      onClick={finishExam}
                      className="flex-1 px-4 py-2 rounded-xl text-sm font-medium bg-green-500 hover:opacity-90 transition-opacity"
                      style={{ color: "#ffffff" }}
                    >
                      Yakunlash
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
                    <AlertTriangle size={24} className="text-red-500" />
                  </div>
                  <h3 className="text-lg font-semibold">Imtihondan chiqish</h3>
                  <p className="text-sm text-secondary">Natija saqlanmaydi</p>
                  <div className="flex gap-3 mt-2 w-full">
                    <button
                      onClick={() => setConfirmModal(null)}
                      className="flex-1 px-4 py-2 rounded-xl text-sm font-medium border border-border text-secondary hover:opacity-70 transition-colors"
                    >
                      Ortga
                    </button>
                    <button
                      onClick={abandonExam}
                      className="flex-1 px-4 py-2 rounded-xl text-sm font-medium bg-red-500 hover:opacity-90 transition-opacity"
                      style={{ color: "#ffffff" }}
                    >
                      Chiqish
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Error Modal */}
      {errorMsg && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="rounded-2xl shadow-xl max-w-sm w-full p-6 border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center">
                <AlertTriangle size={24} className="text-amber-500" />
              </div>
              <h3 className="text-lg font-semibold">Xatolik</h3>
              <p className="text-sm text-secondary">{errorMsg}</p>
              <button
                onClick={() => setErrorMsg(null)}
                className="mt-2 px-6 py-2 rounded-xl text-sm font-medium text-white bg-accent hover:opacity-90 transition-opacity"
              >
                Tushundim
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamSessionPage;
