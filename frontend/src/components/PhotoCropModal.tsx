// Avatar uchun doiraviy crop modali.
// Foydalanuvchi rasmni harakatlantirishi va zoom qilishi mumkin —
// "Saqlash" bosilganda canvas orqali kvadrat rasm chiqariladi.
//
// Output — `Blob` (image/png), uni server'ga upload qilish kerak.

import React, { useEffect, useRef, useState } from "react";
import { X, Check } from "lucide-react";

interface Props {
  file: File | Blob;
  onCancel: () => void;
  onSave: (cropped: Blob) => void | Promise<void>;
  /** Output rasm o'lchami (kvadrat). Default 512px. */
  outputSize?: number;
  /** Saqlash paytida tugmani disable qilish (yuklanmoqda holati). */
  saving?: boolean;
}

const VIEWPORT = 320; // ekrandagi crop kvadratining tomoni px
const CIRCLE = 280; // doiraviy mask diametri

const PhotoCropModal: React.FC<Props> = ({ file, onCancel, onSave, outputSize = 512, saving }) => {
  const [src, setSrc] = useState<string | null>(null);
  const [imgW, setImgW] = useState(0);
  const [imgH, setImgH] = useState(0);
  const [scale, setScale] = useState(1);
  const [minScale, setMinScale] = useState(1);
  const [maxScale, setMaxScale] = useState(4);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  // Faylni image'ga aylantirish
  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => setSrc(reader.result as string);
    reader.readAsDataURL(file);
  }, [file]);

  // Rasm yuklangach o'lchamlarni o'lchaymiz va center'ga joylashtiramiz
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      setImgW(img.naturalWidth);
      setImgH(img.naturalHeight);
      const fit = Math.max(CIRCLE / img.naturalWidth, CIRCLE / img.naturalHeight);
      setMinScale(fit);
      setMaxScale(fit * 5);
      setScale(fit);
      setTx(0);
      setTy(0);
    };
    img.src = src;
  }, [src]);

  // Drag — translate
  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    dragStart.current = { x: e.clientX, y: e.clientY, tx, ty };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    setTx(dragStart.current.tx + (e.clientX - dragStart.current.x));
    setTy(dragStart.current.ty + (e.clientY - dragStart.current.y));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    dragging.current = false;
    try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  // Bound translate so image always covers the circle
  useEffect(() => {
    if (!imgW || !imgH) return;
    const w = imgW * scale;
    const h = imgH * scale;
    const halfW = w / 2;
    const halfH = h / 2;
    const halfC = CIRCLE / 2;
    const limX = Math.max(0, halfW - halfC);
    const limY = Math.max(0, halfH - halfC);
    setTx((v) => Math.max(-limX, Math.min(limX, v)));
    setTy((v) => Math.max(-limY, Math.min(limY, v)));
  }, [scale, imgW, imgH]);

  const handleSave = async () => {
    if (!src || !imgW || !imgH) return;
    const canvas = document.createElement("canvas");
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext("2d")!;

    // Image yuklash
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.src = src;
    });

    // Circle markazi va source (image koordinatalari)
    // Viewport markazidan tx,ty offset bilan, scale qo'llanilgan
    // Output canvas: outputSize x outputSize
    // Source crop window — circle diameter (CIRCLE) image-space scale ga bo'lgan
    const srcSize = CIRCLE / scale;
    const cx = imgW / 2 - tx / scale;
    const cy = imgH / 2 - ty / scale;
    const sx = cx - srcSize / 2;
    const sy = cy - srcSize / 2;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, outputSize, outputSize);
    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, outputSize, outputSize);

    canvas.toBlob(
      (blob) => {
        if (blob) onSave(blob);
      },
      "image/png",
      0.95
    );
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="relative rounded-2xl p-4 sm:p-6 w-full max-w-md"
        style={{
          backgroundColor: "var(--color-card-bg)",
          border: "1px solid var(--color-border)",
          boxShadow: "0 20px 60px -10px rgba(0,0,0,0.5)",
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
            Rasmni joylashtirish
          </h3>
          <button
            onClick={onCancel}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors"
            style={{ color: "var(--text-secondary)" }}
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs mb-4 text-center" style={{ color: "var(--text-secondary)" }}>
          Rasmni surib joylashtiring va zoom slayderdan masshtablash
        </p>

        {/* Crop area */}
        <div
          className="relative mx-auto rounded-xl overflow-hidden select-none"
          style={{ width: VIEWPORT, height: VIEWPORT, backgroundColor: "#0a0a0f", touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {src && (
            <img
              src={src}
              alt="crop"
              draggable={false}
              className="absolute pointer-events-none"
              style={{
                top: "50%",
                left: "50%",
                width: imgW * scale,
                height: imgH * scale,
                transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px))`,
              }}
            />
          )}

          {/* Doiraviy mask overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              boxShadow: `inset 0 0 0 9999px rgba(0,0,0,0.55)`,
              clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%)`,
              maskImage: `radial-gradient(circle ${CIRCLE / 2}px at 50% 50%, transparent 99%, #000 100%)`,
              WebkitMaskImage: `radial-gradient(circle ${CIRCLE / 2}px at 50% 50%, transparent 99%, #000 100%)`,
            }}
          />
          {/* Doira chegarasi — vizual yo'naltiruvchi */}
          <div
            className="absolute pointer-events-none border-2"
            style={{
              top: "50%",
              left: "50%",
              width: CIRCLE,
              height: CIRCLE,
              transform: "translate(-50%,-50%)",
              borderColor: "rgba(255,255,255,0.85)",
              borderRadius: "50%",
              boxShadow: "0 0 0 1px rgba(0,0,0,0.4)",
            }}
          />
        </div>

        {/* Zoom slider */}
        <div className="mt-4 px-1">
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              −
            </span>
            <input
              type="range"
              min={minScale}
              max={maxScale}
              step={0.01}
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
              className="flex-1 h-2 rounded-full cursor-pointer accent-[#3b82f6]"
              style={{ background: "rgba(59,130,246,0.18)" }}
            />
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              +
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-semibold transition-colors hover:bg-white/5"
            style={{ color: "var(--text-secondary)" }}
          >
            Bekor qilish
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-1.5 transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            style={{
              background: "linear-gradient(135deg, #3b82f6, #6366f1)",
              color: "#fff",
              boxShadow: "0 4px 14px -4px rgba(59,130,246,0.55)",
            }}
          >
            <Check size={14} />
            Saqlash
          </button>
        </div>
      </div>
    </div>
  );
};

export default PhotoCropModal;
