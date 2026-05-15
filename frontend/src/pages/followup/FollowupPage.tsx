// EDIT-028 — Standalone followup tasklari sahifasi
//
// Sotuvchi rejimi (manager role) — faqat o'z tasklari (avtomatik filter).
// Admin/ROP — manager filter bilan barchasini ko'radi.
//
// Voronka sahifa ichida ham bor (VoronkaFollowupTab), lekin alohida sahifa
// sidebar'dan tezroq kirish uchun.

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { managersService } from "../../services/managers.service";
import VoronkaFollowupTab from "../voronka/VoronkaFollowupTab";
import { useAuth } from "../../store/authStore";
import { ClipboardList } from "lucide-react";

const FollowupPage: React.FC = () => {
  const { userRole } = useAuth();
  const isAdmin = userRole === "company";

  const [selectedManager, setSelectedManager] = useState<string>("all");

  const { data: managers } = useQuery({
    queryKey: ["managers"],
    queryFn: managersService.getAll,
    enabled: isAdmin,
  });

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
            <ClipboardList size={20} className="text-accent" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Followup tasklari</h1>
            <p className="text-xs text-secondary">
              Ishlanayotgan lidlar uchun qayta qo'ng'iroq rejasi
            </p>
          </div>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-secondary">Menejer:</span>
            <select
              value={selectedManager}
              onChange={(e) => setSelectedManager(e.target.value)}
              className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm text-white"
            >
              <option value="all">Hammasi</option>
              {managers?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <VoronkaFollowupTab
        managerId={selectedManager === "all" ? undefined : selectedManager}
      />
    </div>
  );
};

export default FollowupPage;
