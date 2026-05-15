# Changelog — Sprint 1-6 (2026-05-14)

**Manba:** `docs/video-edits-plan-v2.md` (44 EDIT-ID)
**Yig'ilish:** 2026-05-04 (`docs/videotexts.md` transkripti, Yandex deferred STT)
**Implementatsiya sanasi:** 2026-05-14
**Boshlang'ich commit:** `cc3b7a1` (Initial snapshot)
**Yakuniy commit:** `d1b1a7a` (Sprint 6 types)
**Jami commit:** 25
**Jami EDIT:** 44 (hammasi yopilgan)

> **Diqqat:** Bu o'zgarishlar **lokal git'da** commit qilingan. Server'ga deploy **qilinmagan**. Prod DB'da migrate **bajarilmagan**. Deploy oldidan staging'da sinash kerak.

---

## Sprint Roadmap

| Sprint | Mavzu | EDIT'lar | Hafta |
|---|---|---|---|
| 1 | Avtomat bot + Filter bug + Audit + Soft-delete | 002, 006-009, 019, 040 | 1 |
| 2 | Dashboard 2-tier + KUNLIK KONTROL + Daily summary + Jarima | 001, 003, 010-014 | 1 |
| 3 | Audit 7+1 etap + Radar + Gap + Templates | 015-018, 020, 021 | 1.5 |
| 4 | KPI module + FilterPreset + Dashboard work status | 005, 022-024, 027 | 1 |
| 5 | Audio Search + Profile bug + Playlists + Awards | 029-031, 033, 034 | 1 |
| 6 | Voronka + Training + Knowledge + Tariff + Geo + 2FA + Best calls | 025, 026, 028, 032, 035-039, 041-044 | 0.5 |

---

## Yangi Prisma modellar (15 ta)

| Model | Sprint | EDIT | Maqsad |
|---|---|---|---|
| `WorkSession` | 2 | 010/011/013 | Sotuvchi kel/ket vaqti |
| `JarimaRule` | 2 | 014 | Per-company jarima qoidalari |
| `JarimaRecord` | 2 | 014 | Kunlik jarima yozuvi |
| `AuditTemplate` | 3 | 021 | Sozlanadigan audit checklist |
| `KpiRule` | 4 | 022/024 | Tier-based KPI foizlari |
| `KpiPlan` | 4 | 023/024 | Per-manager / company plan |
| `FilterPreset` | 4 | 005 | Saqlanadigan filtr preset'lar |
| `SmartPlaylist` | 5 | 033 | Haftalik avtomat playlistlar |
| `WeeklyAward` | 5 | 034 | Voice Awards nominatsiyalar |
| `LeadAssignment` | 6 | 032 | Cross-potok lid o'tkazish tarixi |
| `TrainingSession` | 6 | 035 | Test sotuvchi (training mode) |
| `KnowledgeArticle` | 6 | 037 | Darsliklar / Knowledge Base |
| `CourseTariff` | 6 | 038 | Konsultant tarif (BigInt narx) |
| `OfficeRegion` | 6 | 039 | Mijoz viloyatlari + ofis taklif turi |
| `TwoFactorAuth` | 6 | 042 | TOTP 2FA (Manager + Company) |

**Mavjud model'larga field qo'shildi:**
- `CriteriaCategory.weight Float?` (EDIT-019) — Sapronova weighted average uchun
- `Manager.isActive` (EDIT-040) — allaqachon mavjud, faqat semantic izoh qo'shildi
- `AudioFile` API javobiga `leadResponsibleManager` qo'shildi (EDIT-031, schema o'zgartirilmagan)

---

## Migration buyrug'i

```bash
cd backend
npm run prisma:migrate dev --name salesai_sprint1_to_6_full
# yoki bosqichma-bosqich:
# npm run prisma:migrate dev --name sprint1_schema
# npm run prisma:migrate dev --name sprint2_schema
# ...

# Default vaznlar va etaplar (Sprint 1-3 audit uchun)
npx ts-node seed-criteria-weights.ts
npx ts-node seed-default-audit-stages.ts

# Yandex deferred STT (Sprint 0 — yig'ilish transkripti uchun ishlatilgan)
# transcribe-meeting.ts allaqachon mavjud
```

---

## Yangi env o'zgaruvchilar

```bash
# Sprint 1
MIN_AVG_CHECK_AMOUNT=500000   # O'rtacha chek hisoblashda mayda sotuvlar threshold

# Kill-switchlar (test rejimida)
DISABLE_DAILY_REPORTS=1       # 20:10/11/12/13 Telegram avtomat hisobotlar
DISABLE_JARIMA_CRON=1         # 20:30 jarima hisobi
DISABLE_WEEKLY_PLAYLISTS=1    # Yakshanba 22:00 playlists + awards
```

---

## Sprint 1 — KRITIK (4 commit)

### EDIT-040: Manager soft-delete — `2c80861`
**Maqsad:** Menejer o'chirilganda audio/sales saqlash.
- `Manager.isActive` (allaqachon bor edi) ishlatildi
- `DELETE /api/managers/:id` endi `update isActive=false`
- `GET /api/managers` default faqat aktivlar (`?includeInactive=true` admin uchun)
- Frontend: "O'chirish" → "Faolsizlantirish" har joyda
- 5 fayl o'zgartirildi: `managers.controller.ts`, `managers.service.ts`, `ManagerActions.tsx`, `ManagersArchivedTab.tsx`, `ManagersTab.tsx`

### EDIT-019: Audit weighted overall score — `41e61e1`
**Maqsad:** Audit ball'lari Sapronova vaznlari bilan hisoblansin.
- `CriteriaCategory.weight Float?` schema'ga qo'shildi
- `effective_weight = (CriteriaCategory.weight ?? 1) × Criteria.weight`
- `computeWeightedOverallScore` — `Σ(score × w) / Σ w`
- Online (`processor.ts`) va batch (`batch-backfill.ts`) ikkalasi yangilangan
- Rating'da `criteriaScore` ham weighted (E'tiroz 60%, Kelishuv 100% endi haqiqiy ta'sirga ega)
- Admin: `POST /api/criteria/categories` body'da `weight` (0-100)
- Seed: `backend/seed-criteria-weights.ts`

### EDIT-006/007/008/009: Telegram bot avtomat hisobotlar — `62324c6`
**Maqsad:** Qo'lda screenshot tashlashni avtomatlashtirish.
- 4 ta yangi cron (Asia/Tashkent):
  - **20:10** — `sendUmumiyReport` — konversiya, to'liq sotuv, qisman, ishlanayotgan, lost
  - **20:11** — `sendPerSalesmanReport` — per-menejer alohida
  - **20:12** — `sendAuditReport` — kunlik audit ballari (avval o'chirilgan edi, qaytarildi)
  - **20:13** — `send9DaySummary` — Claude/Gemini AI 9-kunlik xulosa (fallback: statik raqamlar)
- `daily-reports.ts` (yangi, 813 qator)
- `DISABLE_DAILY_REPORTS=1` env

### EDIT-002: Pipeline filter bug + avgCheck threshold — `82c30f3`
**Maqsad:** 774 vs 566 raqam farqi (Bitrix mode filter bug) + 200k mambit threshold.
- **5 ta bug joyi topildi:**
  - `sales.controller.ts:328-343` (`computeByManagerMap`) — Bitrix yo'lda pipelineIds o'tkazilmagan
  - `sales.controller.ts:1317-1326` (`getManagersSales`) — xuddi shu
  - `sales.controller.ts:519` (`computePeriodKpis`) — avgCheck threshold yo'q
  - `sales.controller.ts:800` (`getSalesOverview`) — xuddi shu
  - `summaries.controller.ts:117` — Claude prompt'da consistency
- Yangi: `computeAvgCheck` helper + `MIN_AVG_CHECK_AMOUNT=500000` env
- Threshold faqat avgCheck'ga ta'sir qiladi — totalRevenue, conversion, lid soni o'zgarmaydi

---

## Sprint 2 — MUHIM (5 commit)

### EDIT-001+003: Dashboard 2-tier + Sotuv tsikli — `7255517`
**Maqsad:** Dashboard 2 darajali (Umumiy + Sifatli) + lid → sotuv tsikli.
- `GET /api/dashboard/overview` yangi endpoint
  - **`overall`:** totalLeadCount, totalConversion, totalSales, totalRevenue, avgCheck
  - **`qualified`:** qualifiedLeadCount, qualifiedConversion, fullPaymentCount, ...
  - **`cycle`:** avgDays, medianDays, trimmedAvgDays (lid → first sale)
- Filter: today/week/month/year/custom — Toshkent TZ
- AmoCRM + Bitrix ikkalasi mode
- Frontend: SalesPage 2-zona KPI grouping
- "Chek tekshirildi" = `SalesLead.closedAt IS NOT NULL`

### EDIT-010/011/013: KUNLIK KONTROL — `b694df3`
**Maqsad:** Sotuvchi ish vaqti (kel/ket) + call duration tracking.
- `WorkSession` Prisma model
- Telegram bot: `/keldim` va `/ketdim` komandalar (chat ID → Manager mapping)
- `work-control.service.ts` (289 qator): `checkIn/Out` (idempotent), `getAverages`, `getCallStats`
- `work-control.controller.ts` (483 qator): 7 endpoint
- `WorkControlPage.tsx` (453 qator): 2 tabs
  - **Bugungi jadval:** stat cards + per-manager table
  - **O'rtacha vizual:** Recharts BarChart (6:00-21:00 ticks, yashil/sariq norm)
- `WORK_NORM_MINUTES=450` (7:30), Toshkent UTC+5 hardcoded
- Sidebar: "Kunlik kontrol" nav

### EDIT-012: Daily summary (kunlik to'liq to'lov + asl summa) — `6d3343e`
**Maqsad:** Kunlik to'liq sotuv soni + asl narx (300k + 1.7M + 4M = 6M misol).
- `GET /api/sales/daily-summary?date=YYYY-MM-DD&managerId=`
  - **`day`:** fullPaymentCount, partialPaymentCount, receivedAmount, originalFullAmount, deals[]
  - **`period`:** 30-day rolling stats
  - **`avgPerDay`:** kunlik o'rtacha
  - **`meta.originalPriceSource`:** `"fallback_price"` (SalesLead.originalFullPrice yo'q hozir)
- Frontend SalesPage: 4 KPI cards + 2-tier grouping (yuqorida Umumiy, pastida Sifatli)
- **TODO:** `SalesLead.originalFullPrice` field kerak (hozir = SUM(price))

### EDIT-014: Jarima tizimi — `b7247ac`
**Maqsad:** Kech qolish / kelmaganlik uchun avtomat jarima.
- `JarimaRule` (per-company): `delayThresholdMin=15`, `ratePerMin=5000UZS`, `absenceFee=50000UZS`, `workStartTime="09:00"`
- `JarimaRecord` (per-manager-per-day): unique (managerId, date)
- `jarima-calculator.ts`: WorkSession primary + AudioFile birinchi audio fallback
- Cron: kunlik 20:30 (`DISABLE_JARIMA_CRON=1` kill switch)
- 8 endpoint: `today`, `by-date`, `manager/:id`, `rules` GET/PUT, `mark-paid`, `recompute`, `run-cron`
- `JarimaPage.tsx`: admin table + settings + date picker
- Sidebar: "Jarima" nav (admin/rop)

---

## Sprint 3 — Audit qayta sozlash (4 commit)

### EDIT-016/017/020: Audit page 65/35 + Radar + Gap — `021f0ec`
**Maqsad:** Audit detail vizual qayta tuzish.
- **65/35 CSS Grid layout:** chap (transkript+audio) / o'ng (etaplar + radar + gap)
- **AuditRadarChart.tsx (yangi):** Recharts radar, auto-color (green/yellow/orange/red)
- **AuditGapAnalysis.tsx (yangi):** per-stage gap = weight - (score/100)*weight
  - High severity (≥40%), medium (≥20%), low (>0)
- `TranscriptionPage.tsx` redesign + sticky right column
- `AudioDetailPage.tsx`: qo'shimcha Gap Analysis card
- Backend o'zgarish yo'q (`criteria.getAll` allaqachon weight qaytaradi)

### EDIT-015+018: 7+1 Sapronova etap structure — `c028ae6`
**Maqsad:** 7 standart etap + 1 ostona (jami 8) Sapronova vaznlari bilan.
| # | Etap | Vazn |
|---|---|---|
| 1 | Salomlashish | 15% |
| 2 | Tanishuv | 7% |
| 3 | Mijozni aniqlash | 10% |
| 4 | Ehtiyoj + Aktiv tinglash | 15% |
| 5 | Kursni taqdimot | 15% |
| 6 | E'tirozlar bilan ishlash | 60% |
| 7 | Kelishuv + Bosim | 100% |
| 8 | Ostona (yakuniy follow-up) | 5% |
- `default-audit-stages.ts` (yangi): `DEFAULT_STAGES` + `setupDefaultAuditStages`
- `seed-default-audit-stages.ts` (yangi CLI): yetishmaydigan Criteria yaratadi, default 20'da qolganlarini Sapronova'ga to'g'rilaydi (`--force` flag bilan barchasi)
- `POST /api/audit/setup-default-stages` (admin company only)
- `call-analyzer.ts`: AI prompt'ga explicit Sapronova tartibi
- Avval qo'shilgan `seed-criteria-weights.ts` bilan komplementar

### EDIT-021: AuditTemplate CRUD + Apply — `9e7e5ce`
**Maqsad:** Har kompaniya o'z audit checklist'ini saqlay olsin.
- `AuditTemplate` model: companyId + name (unique) + criteria JSON + isDefault
- 6 endpoint: list/getOne/create/update/remove/apply
- **`POST /api/audit-templates/:id/apply`** atomic `$transaction`:
  - Eski `CriteriaCategory + Criteria` to'liq tozalaydi
  - Template'dan qayta yaratadi
- Default flag uniqueness (1 ta default per company)
- Admin sahifa: `AuditTemplatesPage.tsx` (734 qator) — table + Modal editor
- Sidebar: "Audit Templates" admin nav

---

## Sprint 4 — KPI + Filter (4 commit)

### EDIT-022/023/024: KPI module — `92de844`
**Maqsad:** Tier-based KPI (foiz × tushirgan summa) + plan vs actual.
- `KpiRule`: tier name, minAmount BigInt, maxAmount BigInt?, percentage
- `KpiPlan`: managerId? (null = company-wide), periodType, targetAmount BigInt
- `kpi-calculator.ts`: tier matching, SalesLead.isSale aggregation
- 11 endpoint: my, manager/:id, company-summary, rules CRUD, plans CRUD, plan-progress
- **BigInt → JSON:** string serialization
- **Permission:** manager → faqat o'zi, company → admin
- Frontend:
  - `KpiSalespersonView.tsx`: o'zining KPI + tier + plan progress + bonus placeholder
  - `KpiAdminView.tsx`: 3 tab (Overview/Tiers/Plans)
  - `KpiTiersTab.tsx`: bulk CRUD + overlap validation + seed defaults (3/4/5%)
  - `KpiPlansTab.tsx`: per-manager + company-wide, BigInt-safe inputs
- Sidebar: "KPI" nav (hammaga)
- **TODO:** Bonus + Google Sheets integratsiya (finans API yo'q)

### EDIT-005: FilterPreset — `d0de002`
**Maqsad:** "50-potok bugungi" kabi filter preset'larni saqlash.
- `FilterPreset` model: pageContext, criteria JSON, isShared, userId?
- 6 endpoint: GET/POST/PUT/DELETE + `/:id/share`
- **Manba filter:** EDIT-002'da `Lead.sourceId`/`SalesLead.leadTags` bo'yicha allaqachon ishladi
- **Frontend:** `FilterPresetDropdown.tsx` (qayta ishlatiluvchi)
  - Dropdown + Save modal
  - 1-click Load → applies criteria
  - Admin: shared toggle
  - Manager: o'z + shared
- SalesPage filter bar'ga integratsiya
- pageContext whitelist (sales/dashboard/leads/audit/audio/voronka/rating)

### EDIT-027: Dashboard work hours — `a5eb7e4`
**Maqsad:** Dashboard'da sotuvchilarning bugungi kel/ket holati.
- `GET /api/dashboard/overview` javobiga `managerWorkStatus[]` qo'shildi:
  - managerId, name, photoUrl, checkIn, checkOut, status, totalMinutesToday, callsToday
- Period filter'dan mustaqil — har doim BUGUNGI Toshkent kuni
- Ochiq sessiya: real-time `Date.now() - checkIn`
- `DashboardPage.tsx`: yangi "Sotuvchilar bugun" section
  - Badge: `working` (yashil pulse), `left` (kulrang), `absent` (qizil)
  - Refetch interval: 5 daqiqa

---

## Sprint 5 — Search + Playlists (4 commit)

### EDIT-029+030: Audio Search (telefon + tabiiy til) — `4d46a16`
**Maqsad:** Hamma audiolardan telefon/ism/ibora bo'yicha qidiruv.
- **Phone normalize:** `+998 88 388 55 88` → last 9 digits → `LIKE '%883885588%'`
- **Text fields (ILIKE insensitive):** `AudioFile.transcription`, `Analysis.summary`, `Manager.name`, `Client.name/region`, `statusName/pipelineName/sourceName`
- **Auto-detect:** `looksLikePhone(q)` → phone search yo'naltiradi
- **Combined:** text+phone intersect (JS filter)
- `GET /api/search/audio?q=...&phone=...&managerId=...&from=...&to=...&limit&offset`
- Highlight `<mark>` snippets, `matchedFields[]` chips
- Frontend SearchPage: 2 tab ("AI savol-javob" / "Audio qidiruv")
  - `AudioSearchCard`: avatar+ism, mijoz, sana, score badge, sentiment, sale badge
  - Pagination, session cache, FilterPresetDropdown integration

### EDIT-031: Profile binding bug — `98c5bf9`
**Maqsad:** Nurgul akkauntida boshqa sotuvchi gaplashganday ko'rinish.
- **Tahlil:** Bug display-only edi — data model to'g'ri:
  - `AudioFile.managerId` = qo'ng'iroq qilgan menejer
  - `Lead.responsibleManagerId` = lid mas'ul
  - UI faqat bittasini ko'rsatardi
- **Yechim:** `resolveLeadResponsibleManager()` 3-level fallback:
  1. `AudioFile.saleResponsibleManagerId`
  2. `SalesLead.responsibleManagerId` (eng yangi sync)
  3. `Lead.responsibleManagerId` (Bitrix)
- `getOne` + `getSharedAudio` endi `leadResponsibleManager` qaytaradi (faqat farq qilsa)
- Frontend `AudioDetailPage`: "Yozgan: X" + sariq badge "Lid mas'ul: Y" (farq bo'lsa)
- `LoginPage`: hint "Avval boshqa akkauntdan chiqing" (2FA dan oldin temp mitigation)

### EDIT-033+034: Smart Playlists + Awards — `467f3ab`
**Maqsad:** Haftalik avtomat playlist va medal nominatsiya.
- `SmartPlaylist` model: weekStart, category, audioIds[], rationale
- `WeeklyAward` model: weekStart, category, managerId?, audioId?
- **8 playlist kategoriyasi:** `best_call`, `best_hot_lead`, `best_objection_win`, `open_ending_best`, `won_week`, `lost_week`, `best_seller_week`, `weakest_seller_week`
- **5 award kategoriyasi:** `best_seller`, `best_call`, `biggest_growth`, `best_objection`, `weakest_seller`
- Cron: **Yakshanba 22:00 Toshkent** (`DISABLE_WEEKLY_PLAYLISTS=1` kill switch)
- `weekly-reports.ts` (yangi): `sendWeeklyAwards` Telegram e'lon (alohida `daily-reports.ts`'ga tegmaslik)
- Endpoints: `/api/playlists/weekly/*`, `/api/awards/*`
- `PlaylistsPage.tsx` to'liq qayta yozildi:
  - Hafta picker (ChevronLeft/Right)
  - Awards card yuqorida
  - Weekly playlist grid + detail view
  - Admin: regenerate + announce tugmalari
- SQL migration: `prisma/migrations/20260514_weekly_playlists_awards/`

---

## Sprint 6 — Final modules (2 commit, 44+ fayl)

### EDIT-025/026/028/032: Voronka + Followup + Lead Journey — (Sprint 6 schema commit)
**Maqsad:** Lid manbasi alohida, potok filter, followup tracker, lid o'tkazish tarixi.
- `LeadAssignment` model: leadId/salesLeadId, managerId, pipelineId, history fields
- **EDIT-025 Voronka by source:**
  - `voronka.controller.ts`: `getBySource` (per-source aggregate)
  - `VoronkaSourceTab.tsx`: unique leads, sales, conversion, top potok/sotuvchi
- **EDIT-026 Pipeline filter:** VoronkalarPage filter popover + FilterPresetDropdown (`pageContext="voronka"`)
- **EDIT-028 Followup tracker:**
  - `followup-tracker.ts`: `getFollowupTasks` + priority + status filter
  - `voronka.controller.ts`: `getDropoffStages` (per-stage loss)
  - `followup.controller.ts` (yangi): standalone `/api/followup-tasks`
  - `VoronkaFollowupTab.tsx` + `FollowupPage.tsx` (yangi `/followup` route)
- **EDIT-032 Cross-potok Lead Journey:**
  - `lead-journey.ts`: `AssignmentEntry` + `buildAssignmentHistory` (DB yoki audio fayllardan derive)
  - `POST /api/leads/:leadId/reassign` (admin/ROP, history-preserving)
  - `LeadJourneyPage.tsx`: assignment timeline + Re-assign modal

### EDIT-035/036/037: Training + Exam + Knowledge — (Sprint 6 commit)
- **EDIT-035 Test sotuvchi:**
  - `TrainingSession` model: scenarioName, audioId?, score, status
  - `training.controller.ts`: 7 endpoint
  - `TrainingPage.tsx`: filter, create modal (scenario presets + custom), edit/complete/delete, admin stats
- **EDIT-036 Voice Exam scenario:**
  - `default-scenarios.ts`: yangi `price_drop_followup` ssenariy (hard, category="qayta", order=7)
- **EDIT-037 Knowledge Base:**
  - `KnowledgeArticle` model: companyId, category (moliya/sud_kassi/kurs/umumiy/audit_insight), content Markdown
  - 6 endpoint + `createArticleFromAudit` (audio analysis → article auto-generation)
  - `KnowledgePage.tsx`: 2-panel UI (kategoriyalar+search / markdown viewer + admin modal)
- Sidebar: "Test sotuvchi" + "Knowledge Base"

### EDIT-038/039/041: Tariff + Geo + AmoCRM status — (Sprint 6 commit)
- **EDIT-038 Konsultant tarif:**
  - `CourseTariff` model: basePrice BigInt, monthCount, startMonth, discounts JSON, smsEnabled
  - `POST /api/tariffs/:id/calculate` — discount kalkulyator (body: `activeConditions: ["register_today"]`)
  - `TariffsPage.tsx`: card layout + discount modal
- **EDIT-039 Geo:**
  - `OfficeRegion` model: region, offerType (office_visit/online_only/both)
  - `GET /api/geo/uzbekistan-regions` (14 viloyat)
  - `GET /api/geo/leads/:leadId/suggestion` — Client.region orqali
  - `OfficeRegionsPage.tsx` + `LeadGeoSuggestionWidget.tsx`
  - **Note:** Lead.region qo'shilmadi (Client.region orqali ishlaydi)
- **EDIT-041 AmoCRM bind status:**
  - `manager-amocrm-status.controller.ts`: 4 manbadan kompozit:
    1. `amocrm_sync` (Manager.id = `amo_<userId>`)
    2. `sales_lead` (SalesLead.amocrmUserId)
    3. `manual` (audio activity only)
    4. `none`
  - `ManagersAmoCRMStatusPage.tsx`: connected/disconnected filter + warnings

### EDIT-042/043/044: 2FA + Audio summary + Best calls — (Sprint 6 commit)
- **EDIT-042 Two-Factor Auth (TOTP):**
  - `TwoFactorAuth` model: userType (manager|company), method, secret, backupCodes[]
  - `totp.ts` (yangi): RFC 6238 (HMAC-SHA1, ±1 window, constant-time, native `crypto`)
  - 5 endpoint: login-verify, status, setup, verify, disable
  - **Pending token:** in-memory Map 5 min TTL (production'da Redis tavsiya)
  - **8 ta backup code** (XXXXX-XXXXX format)
  - Frontend:
    - `LoginPage`: 2FA step 2 (TOTP yoki backup code)
    - `TwoFactorTab.tsx`: QR (Google Chart API), backup codes, password-confirmed disable
- **EDIT-043 Audio summary prominent:**
  - `AudioDetailPage`: yangi "Suhbat xulosasi" Card audio meta'dan keyin
  - `react-markdown` + `remark-gfm` (mavjud paket)
- **EDIT-044 Best calls (Avliyo):**
  - `audioSearchHandler`'ga `minScore` + `sort=score-desc`
  - `SearchPage`: 3-tab "Avliyo" + `BestCallsPanel`
    - minScore slider (0-100, step 5)
    - 3 preset ("A'lo 80+", "Yaxshi 60+", "Hammasi")
    - Trofey ikonkasi, sariq aksent

---

## Frontend yangi sahifalar va route'lar

| Sahifa | Route | Sprint | Role |
|---|---|---|---|
| Kunlik kontrol | `/work-control` | 2 | All |
| Jarima | `/jarima` | 2 | Admin/ROP |
| KPI | `/kpi` | 4 | All (role-based view) |
| Audit Templates | `/admin/audit-templates` | 3 | Company admin |
| Followup tracker | `/followup` | 6 | All |
| Training (Test sotuvchi) | `/training` | 6 | All |
| Knowledge Base | `/knowledge` | 6 | All |
| Knowledge Articles | `/knowledge/articles` | 6 | All |
| Tarif sozlamalari | `/admin/tariffs` | 6 | Admin |
| Ofis viloyatlari | `/admin/office-regions` | 6 | Admin |
| AmoCRM Status | `/managers/amocrm-status` | 6 | Admin |
| 2FA Setup | `/profile?tab=two-factor` | 6 | All |

---

## Backend yangi endpoint'lar (~50 ta)

```
# Dashboard (Sprint 2)
GET    /api/dashboard/overview                   # 2-tier metrics + cycle + managerWorkStatus

# Work Control (Sprint 2)
GET    /api/work-control/today
GET    /api/work-control/manager/:id
GET    /api/work-control/averages
POST   /api/work-control/check-in
POST   /api/work-control/check-out
PUT    /api/work-control/session/:id

# Jarima (Sprint 2)
GET    /api/jarima/today
GET    /api/jarima/by-date
GET    /api/jarima/manager/:id
GET    /api/jarima/rules
PUT    /api/jarima/rules
POST   /api/jarima/mark-paid/:id
POST   /api/jarima/recompute
POST   /api/jarima/run-cron

# Daily Summary (Sprint 2)
GET    /api/sales/daily-summary                  # day + period + avgPerDay

# Audit Templates (Sprint 3)
GET    /api/audit-templates
POST   /api/audit-templates
PUT    /api/audit-templates/:id
DELETE /api/audit-templates/:id
POST   /api/audit-templates/:id/apply            # atomic transaction

# Setup default audit (Sprint 3)
POST   /api/audit/setup-default-stages           # admin company only
POST   /api/criteria/setup-default-stages        # alias

# KPI (Sprint 4)
GET    /api/kpi/my
GET    /api/kpi/manager/:id
GET    /api/kpi/company-summary
GET    /api/kpi/rules
PUT    /api/kpi/rules                            # bulk + overlap validation
POST   /api/kpi/rules/seed-defaults              # 3/4/5%
GET    /api/kpi/plans
POST   /api/kpi/plans
PUT    /api/kpi/plans/:id
DELETE /api/kpi/plans/:id
GET    /api/kpi/plan-progress

# FilterPreset (Sprint 4)
GET    /api/filter-presets?pageContext=
POST   /api/filter-presets
PUT    /api/filter-presets/:id
DELETE /api/filter-presets/:id
POST   /api/filter-presets/:id/share

# Audio Search (Sprint 5)
GET    /api/search/audio                         # q, phone, managerId, from, to, minScore, sort, limit, offset

# Playlists + Awards (Sprint 5)
GET    /api/playlists/weekly/definitions
GET    /api/playlists/weekly
GET    /api/playlists/weekly/:id/audios
POST   /api/playlists/regenerate
GET    /api/awards/definitions
GET    /api/awards
POST   /api/awards/announce

# Voronka + Followup (Sprint 6)
GET    /api/voronka/by-source
GET    /api/voronka/:name/dropoff
GET    /api/followup-tasks?managerId=&status=&sortBy=

# Leads (Sprint 6)
POST   /api/leads/:leadId/reassign               # admin/ROP

# Training (Sprint 6)
GET    /api/training/sessions
POST   /api/training/sessions
GET    /api/training/sessions/:id
PATCH  /api/training/sessions/:id
POST   /api/training/sessions/:id/complete
DELETE /api/training/sessions/:id
GET    /api/training/stats

# Knowledge (Sprint 6)
GET    /api/knowledge/articles
POST   /api/knowledge/articles
GET    /api/knowledge/articles/:id
PATCH  /api/knowledge/articles/:id
DELETE /api/knowledge/articles/:id
POST   /api/knowledge/articles/from-audit        # AI auto-generation

# Tariff (Sprint 6)
GET    /api/tariffs
POST   /api/tariffs
PUT    /api/tariffs/:id
DELETE /api/tariffs/:id
POST   /api/tariffs/:id/calculate                # discount calculator

# Geo (Sprint 6)
GET    /api/geo/uzbekistan-regions
GET    /api/geo/regions
POST   /api/geo/regions
PUT    /api/geo/regions/:id
DELETE /api/geo/regions/:id
GET    /api/geo/stats
GET    /api/geo/leads/:leadId/suggestion

# AmoCRM status (Sprint 6)
GET    /api/managers/amocrm-status
GET    /api/managers/:id/amocrm-status

# 2FA (Sprint 6)
POST   /api/auth/2fa/login-verify
GET    /api/auth/2fa/status
POST   /api/auth/2fa/setup
POST   /api/auth/2fa/verify
POST   /api/auth/2fa/disable
```

---

## Telegram bot yangi imkoniyatlar

### Komandalar (Sprint 2)
- `/keldim` — ishga keldim (yangi `WorkSession` yaratiladi)
- `/ketdim` — ishdan ketdim (open session yopiladi)

### Avtomat hisobotlar (Sprint 1 + 5)
- **Kunlik (Asia/Tashkent):**
  - 20:10 — Umumiy ko'rsatkichlar (`sendUmumiyReport`)
  - 20:11 — Per-sotuvchi (`sendPerSalesmanReport`)
  - 20:12 — Audit ballari (`sendAuditReport`)
  - 20:13 — 9-kunlik AI xulosa (`send9DaySummary` — Claude/Gemini fallback)
  - 20:30 — Jarima hisobi (`runJarimaCron`)
- **Haftalik:**
  - Yakshanba 22:00 — Smart Playlists generatsiya + Awards e'loni (`sendWeeklyAwards`)

---

## TypeScript Validation

| Sprint | Backend `tsc --noEmit` | Frontend `tsc --noEmit` |
|---|---|---|
| 1 | ✅ Clean | ✅ Clean |
| 2 | ✅ Clean | ✅ Clean |
| 3 | ✅ Clean | ✅ Clean (Vite build 6s) |
| 4 | ✅ Clean | ✅ Clean |
| 5 | ✅ Clean (72/72 tests) | ✅ Clean (62/62 tests) |
| 6 | ✅ Clean | ✅ Clean |

---

## Deploy Status

| Element | Status |
|---|---|
| Lokal git commits | ✅ 25 commit |
| Lokal TypeScript | ✅ Clean (backend + frontend) |
| Prisma migration files | ⚠️ Yaratilmagan (faqat Sprint 5 SQL bor) |
| Prisma generate | ✅ Sprint-larda bajarilgan |
| GitHub push | ❌ Remote ulanmagan |
| Staging deploy | ❌ Qilinmagan |
| Production deploy (server5) | ❌ Qilinmagan |
| Production DB migrate | ❌ Bajarilmagan |

---

## Deploy uchun keyingi qadamlar

### 1. Staging'da migrate sinash (TAVSIYA)
```bash
# Staging DB'ga yo'naltirilgan terminal'da:
cd backend
DATABASE_URL="postgresql://test_db..." npm run prisma:migrate dev --name salesai_sprint1_to_6_full
npx ts-node seed-criteria-weights.ts
npx ts-node seed-default-audit-stages.ts
```

### 2. Prod deploy oldidan backup
```bash
# Server5'da:
ssh root@157.180.46.214
pg_dump osiyoismoilova_db | gzip > /backup/osiyoismoilova-pre-sprint6-$(date +%Y%m%d).sql.gz
```

### 3. Kod yuklash (variant)
- **Git push:** `git remote add origin <gitea/github-url> && git push -u origin main`
- **Rsync:** `rsync -avz --exclude='node_modules' --exclude='.env' ./ root@157.180.46.214:/var/www/osiyoismoilovasalesai-backend/`

### 4. Prod migrate (KILL-SWITCH YOQILGAN holatda!)
```bash
# Server5'da:
cd /var/www/osiyoismoilovasalesai-backend

# .env'ga vaqtincha qo'sh:
echo 'DISABLE_DAILY_REPORTS=1' >> .env
echo 'DISABLE_JARIMA_CRON=1' >> .env
echo 'DISABLE_WEEKLY_PLAYLISTS=1' >> .env
echo 'MIN_AVG_CHECK_AMOUNT=500000' >> .env

# Migrate va build
npm install
npm run prisma:migrate deploy    # prod migrate (dev emas!)
npx ts-node seed-criteria-weights.ts
npx ts-node seed-default-audit-stages.ts
npm run build

# PM2 restart
pm2 restart ecosystem.config.js --only osiyoismoilovasalesai-backend
```

### 5. Bosqichma-bosqich kill-switch'larni o'chirish (har 1-2 kun)
```bash
# 1-kun: sanity check (cron'lar o'chirilgan, faqat manual API'lar ishlaydi)
# Test: GET /api/work-control/today, POST /api/kpi/rules/seed-defaults, etc.

# 2-kun: faqat audit weighted score'ni qayta ishlatish
# Test: reanalyze a few audios, verify scores match expectations

# 3-kun: telegram bot komandalar yoqish (/keldim /ketdim)
# Test: bir nechta sotuvchi check-in/out qiladi

# 4-kun: kunlik cron yoqish
# .env: DISABLE_DAILY_REPORTS o'chirish
pm2 restart osiyoismoilovasalesai-backend
# Soat 20:10 da Telegram guruhga hisobot keladi — kuzating

# 5-kun: jarima cron yoqish
# .env: DISABLE_JARIMA_CRON o'chirish

# 7-kun (yakshanba'dan oldin): weekly cron yoqish
# .env: DISABLE_WEEKLY_PLAYLISTS o'chirish
```

---

## Diqqat etishi kerak (Known issues / TODO)

1. **`SalesLead.originalFullPrice` field qo'shilmagan** — EDIT-012 hozir `SUM(price)` fallback bilan ishlaydi. AmoCRM sync uchun `Company.fullPriceFieldId` qo'shilishi kerak.
2. **`Lead.region` alohida field yo'q** — EDIT-039 hozir `Client.region` orqali ishlaydi (AI tahlil orqali to'ldiriladi).
3. **KPI Bonus + Google Sheets integratsiya** — EDIT-023'da TODO placeholder. Finans API'si ulanganda yoqiladi.
4. **2FA pending token in-memory Map** — Production'da Redis tavsiya (multi-instance scaling uchun).
5. **Puppeteer screenshot pipeline yo'q** — EDIT-006 hozir matnli versiya. Kelajakda real screenshot uchun Puppeteer kerak.
6. **Voice Exam weighted score** — Sprint 3'da `voice-exam/grader.ts` out-of-scope qoldi. Keyingi sprintda audit weighted scoring imtihonga ham qo'shish.
7. **AmoCRM sync vs Manager.isActive** — Admin soft-delete qilsa, AmoCRM sync `isActive=true` qaytaradi (sync = "AmoCRM aytsa, shu"). Bu kutilgan, lekin foydalanuvchini ogohlantirish foydali.
8. **STT noise yig'ilish transkriptida** — `docs/videotexts.md`'ning [13:25], [20:33], [28:49-30:03] joylari Yandex STT noise (Turk/Italyan/inglizcha so'zlar fonidagi shovqindan). Implementatsiya rejasidan tashqarida qoldirildi.

---

## Yig'ilgan hujjatlar

| Fayl | Mazmuni |
|---|---|
| `docs/video-edits-plan.md` | v1: Birinchi pravkalar plan'i (ticket-style EDIT-001..036) |
| `docs/video-edits-plan-v2.md` | v2: Birlashtirilgan plan + Sprint roadmap (44 EDIT) |
| `docs/videotexts.md` | Yig'ilish transkripti (4454 so'z, 172 jumla, Yandex deferred STT) |
| `docs/CHANGELOG-2026-05-14.md` | **Bu fayl** — Sprint 1-6 implementatsiyasi |
| `meeting-2026-05-04-plan.md` | Birinchi yig'ilish xulosasi (sprint-grouping) |
| `CLAUDE.md` | Loyiha umumiy ko'rsatmasi (yangilangan: Sprint 1-6 modullari) |
