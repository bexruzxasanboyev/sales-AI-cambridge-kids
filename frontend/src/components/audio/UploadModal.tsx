import React, { useState, useRef, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Upload, File } from "lucide-react";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import { audioService } from "../../services/audio.service";
import { managersService } from "../../services/managers.service";

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const UploadModal: React.FC<UploadModalProps> = ({ isOpen, onClose }) => {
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
    enabled: isOpen,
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
      resetForm();
      onClose();
    },
    onError: (err) => {
      const message = (err as { response?: { data?: { error?: string } } })
        ?.response?.data?.error || "Yuklashda xatolik";
      toast.error(message);
    },
  });

  const resetForm = () => {
    setFile(null);
    setManagerId("");
    setCategory("sotuv");
    setPhoneNumber("");
    setProgress(0);
  };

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
    <Modal isOpen={isOpen} onClose={onClose} title="Audio yuklash" size="lg">
      <div className="space-y-4">
        {/* Drag & drop zona */}
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
            isDragging
              ? "border-accent bg-accent/5"
              : "border-border hover:border-accent/50"
          }`}
        >
          {file ? (
            <div className="flex items-center justify-center gap-3">
              <File size={24} className="text-accent" />
              <div>
                <div className="text-white text-sm">{file.name}</div>
                <div className="text-secondary text-xs">
                  {(file.size / (1024 * 1024)).toFixed(1)} MB
                </div>
              </div>
            </div>
          ) : (
            <>
              <Upload size={32} className="mx-auto text-secondary mb-3" />
              <p className="text-secondary text-sm">
                Audio faylni bu yerga tashlang yoki tanlang
              </p>
              <p className="text-secondary text-xs mt-1">MP3, WAV, OGG — max 100MB</p>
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

        {/* Menejer */}
        <div>
          <label className="block text-sm text-secondary mb-1">Menejer</label>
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

        {/* Kategoriya */}
        <div>
          <label className="block text-sm text-secondary mb-1">Kategoriya</label>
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

        {/* Telefon */}
        <div>
          <label className="block text-sm text-secondary mb-1">Telefon raqami</label>
          <input
            type="text"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="+998 90 123 45 67"
            className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white text-sm"
          />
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
          <Button variant="secondary" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button
            onClick={() => uploadMutation.mutate()}
            loading={uploadMutation.isPending}
            disabled={!file}
          >
            Yuklash va tahlil qilish
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default UploadModal;
