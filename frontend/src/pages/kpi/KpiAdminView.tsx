// EDIT-022/023/024 — KPI admin view (3 tab):
//   1. Ko'rsatkichlar (overview) — barcha menejerlar table + jami stat
//   2. Tier'lar — bosqichli foiz CRUD
//   3. Plan'lar — KPI plan CRUD
import React from "react";
import KpiOverviewTab from "./KpiOverviewTab";
import KpiTiersTab from "./KpiTiersTab";
import KpiPlansTab from "./KpiPlansTab";

const KpiAdminView: React.FC<{ tab: "overview" | "tiers" | "plans" }> = ({ tab }) => {
  if (tab === "overview") return <KpiOverviewTab />;
  if (tab === "tiers") return <KpiTiersTab />;
  return <KpiPlansTab />;
};

export default KpiAdminView;
