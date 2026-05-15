import React, { useState, useRef, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Upload, File, ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { audioService } from "../../services/audio.service";
import { managersService } from "../../services/managers.service";

const AudioUploadPage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [managerId, setManagerId] = useState("");
  const [category, setCategory] = useState("sotuv");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [progress, setProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const { data: managers } = useQuery({
    queryKey: ["managers"],
    queryFn: managersService.getAll,
  });

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!file) throw new Error("Fayl tanlanmadi");
      const formData = new FormData();
      formData.append("audio", file);
      if (managerId) formData.append("managerId", managerId);
      formData.append("category", category);
      if (phoneNumber) formData.append("phoneNumber", phoneNumber);
      return audioService.upload(formData, setProgress);
    },
    onSuccess: () => {
      toast.success("Audio yuklandi va tahlil boshlandi!");
      navigate("/audio");
    },
    onError: (err) => {
      const message = (err as { response?: { data?: { error?: string } } })
        ?.response?.data?.error || "Yuklashda xatolik";
      toast.error(message);
    },
  });

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type.startsWith("audio/")) {
      setFile(droppedFile);
    } else {
      toast.error("Faqat audio fayllar qabul qilinadi");
    }
  }, []);

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm">
        <Link to="/audio" className="text-secondary hover:text-white transition-colors">
          Audio Fayllar
        </Link>
        <ChevronRight size={14} className="text-secondary" />
        <span className="text-white">Yuklash</span>
      </nav>

      <Card>
        <h1 className="text-xl font-semibold text-white mb-6">Audio yuklash</h1>

        <div className="space-y-6">
          {/* Drag & drop zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors ${
              isDragging
                ? "border-accent bg-accent/5"
                : "border-border hover:border-accent/50"
            }`}
          >
            {file ? (
              <div className="flex items-center justify-center gap-3">
                <File size={28} className="text-accent" />
                <div>
                  <div className="text-white text-sm">{file.name}</div>
                  <div className="text-secondary text-xs">
                    {(file.size / (1024 * 1024)).toFixed(1)} MB
                  </div>
                </div>
              </div>
            ) : (
              <>
                <Upload size={40} className="mx-auto text-secondary mb-4" />
                <p className="text-white text-sm font-medium">
                  Audio faylni bu yerga tashlang
                </p>
                <p className="text-secondary text-sm mt-1">
                  yoki faylni tanlash uchun bosing
                </p>
                <p className="text-secondary text-xs mt-3">MP3, WAV, OGG — max 100MB</p>
              </>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setFile(f);
            }}
          />

          {/* Fields */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Menejer */}
            <div>
              <label className="block text-sm text-secondary mb-1.5">Menejer</label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white text-sm"
              >
                <option value="">Tanlanmagan</option>
                {managers
                  ?.filter((m) => m.isActive)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </div>

            {/* Telefon raqami */}
            <div>
              <label className="block text-sm text-secondary mb-1.5">Telefon raqami</label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+998 90 123 45 67"
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white text-sm"
              />
            </div>

            {/* Kategoriya */}
            <div>
              <label className="block text-sm text-secondary mb-1.5">Kategoriya</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white text-sm"
              >
                <option value="sotuv">1-Qo'ng'iroq</option>
                <option value="qayta">Qayta qo'ng'iroq</option>
                <option value="boshqa">Boshqa</option>
              </select>
            </div>
          </div>

          {/* Progress */}
          {uploadMutation.isPending && progress > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-secondary">
                <span>Yuklanmoqda...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 bg-primary rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => navigate("/audio")}>
              Bekor qilish
            </Button>
            <Button
              onClick={() => uploadMutation.mutate()}
              loading={uploadMutation.isPending}
              disabled={!file}
            >
              <Upload size={16} />
              Yuklash
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default AudioUploadPage;
