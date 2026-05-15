# SalesAI — AmoCRM / Vision

AI-powered sotuv qo'ng'iroqlarini tahlil qilish platformasi. Asosan O'zbekiston bozoridagi sotuv jamoalariga yo'naltirilgan — AmoCRM / Bitrix24 CRM bilan integratsiyalashadi, Gemini STT orqali audio'ni transkriptsiya qiladi, Claude/Gemini orqali tahlil qiladi va Telegram orqali coaching yuboradi.

## Repo tuzilmasi

```
.
├── backend/              # Node.js + Express + TypeScript + Prisma
├── frontend/             # React 18 + Vite + Tailwind + React Router
├── docs/
│   ├── video-edits-plan.md      # 2026-05-04 yig'ilish — birinchi pravkalar plan'i
│   ├── video-edits-plan-v2.md   # Birlashtirilgan to'liq plan (44 EDIT)
│   ├── videotexts.md            # Yig'ilish transkripti (Yandex deferred STT)
│   └── CHANGELOG-2026-05-14.md  # Sprint 1-6 implementatsiyasi (44 EDIT)
├── big-quanta-469517-h6-55280c39d520.json   # Google Cloud SA key (backend uchun)
├── client-presentation.md
├── market-research.md
├── meeting-2026-05-04-plan.md   # Birinchi yig'ilish xulosasi
├── plans.md              # To'liq roadmap — bosqichlar va statuslar
└── SalesAI-Prezentatsiya.pptx
```

**Git tarixi:** Loyiha 2026-05-14'da `git init` qilingan. Boshlang'ich snapshot: `cc3b7a1`. Sprint 1-6 (44 EDIT) `cc3b7a1`..`d1b1a7a` orasida — `docs/CHANGELOG-2026-05-14.md`'ga qarang.

## Backend (`backend/`)

**Stack:** Node.js, Express, TypeScript, Prisma (PostgreSQL), ts-node + nodemon.

**Muhim skriptlar:**
- `npm run dev` — nodemon orqali `src/server.ts` ni ts-node bilan ishga tushiradi
- `npm run build` — TypeScript'ni compile qiladi (`dist/`)
- `npm run start` — prod (`node dist/server.js`)
- `npm run prisma:generate` / `npm run prisma:migrate`
- `npm test` / `npm run test:watch` — vitest

**Tuzilma:**
- `src/app.ts` — Express app, CORS, barcha `/api/*` route'lar bu yerda ulanadi
- `src/server.ts` — `initTelegramBot()` + `initScheduler()`. `DISABLE_SCHEDULER=1` / `DISABLE_TELEGRAM=1` env orqali lokal dev'da o'chiriladi (prod DB'ga aralashmaslik uchun)
- `src/controllers/` — 40+ controller: audio, amocrm, coach, dashboard, funnel, knowledge, leads, managers, playlists, scenarios, search, voice-exam, voronka, **work-control**, **jarima**, **kpi**, **filter-preset**, **audit-template**, **awards**, **followup**, **training**, **tariff**, **geo**, **manager-amocrm-status**, va h.k.
- `src/routes/` — har controller uchun route fayli
- `src/services/` — asosiy biznes-logika:
  - `call-transcriber.ts` — Gemini STT + diarization
  - **`yandex-stt.ts`** — Yandex STT v3 streaming (live qo'ng'iroq, exam/trainer uchun)
  - **`yandex-stt-deferred.ts`** — Yandex longRunningRecognize v2 (~4× arzon, batch audio uchun)
  - `call-analyzer.ts` — Claude orqali QA + coaching insights + **weighted overall score (Sapronova)**
  - `processor.ts` — audio ingest pipeline (upload → transcribe → analyze → save)
  - `amocrm.ts`, `amocrm-sync.ts` — AmoCRM OAuth, leads, notes, custom fields
  - `bitrix-sync.ts` — Bitrix24 sync
  - `telegram.ts` — notification bot + **`/keldim` `/ketdim`** bot komandalar
  - `scheduler.ts` — cron jobs:
    - Kunlik 20:10/11/12/13 Toshkent — Telegram avtomat hisobotlar (umumiy/per-sotuvchi/audit/9-kunlik)
    - Kunlik 20:30 — Jarima hisobi
    - Yakshanba 22:00 — Smart Playlists + Awards
    - Top performer refresh, AmoCRM token refresh, va h.k.
  - `top-performer.ts` — kompaniyaning eng yaxshi menejerini aniqlash + playbook generatsiya
  - `objection-library.ts` — avtomatik e'tirozlar bazasi
  - `followup-tracker.ts`, `lead-journey.ts`, `smart-playlists.ts`
  - `conversation-search.ts` — tabiiy tilda qidiruv + **`searchByPhone`, `searchByText`, `searchAudioAdvanced`** (minScore filter bilan)
  - **`work-control.service.ts`** — sotuvchi ish vaqti (Toshkent UTC+5, /keldim/ketdim)
  - **`jarima-calculator.ts`** — kech qolish jarimasi hisoblash
  - **`kpi-calculator.ts`** — tier-based KPI + plan progress
  - **`default-audit-stages.ts`** — Sapronova 7+1 etap default'lari
  - **`weekly-reports.ts`** — yakshanba awards e'loni
  - **`daily-reports.ts`** — 4 ta kunlik Telegram hisobot
- `src/agents/` — layered agent arxitekturasi:
  - `layer1-collection` / `layer2-quality` (pattern-miner, validator)
  - `layer3-intelligence` (benchmark, strategist)
  - `layer4-delivery` / `layer5-advanced` / `layer6-meta`
- `prisma/schema.prisma` — ~1100 qator. Asosiy modellar:
  - **Core:** `Company`, `Manager`, `AmoCredential`, `AudioFile`, `Analysis`
  - **Leads/Sales:** `Lead`, `Client`, `Scenario`, `SalesLead`
  - **Audit:** `CriteriaCategory` (+ `weight Float?`), `Summary`, `SalesPlan`, `ManagerTalkTarget`, **`AuditTemplate`**
  - **Exam/Practice:** `ExamSession`, `ExamScenario`, `PracticeSession`, **`TrainingSession`** (test sotuvchi)
  - **Strategy/Progress:** `GoldenMoment`, `WeeklyStrategy`, `ManagerProgress`
  - **Pipeline/Permission:** `PipelineStageMapping`, `FeaturePermission`, `SalespersonStats`
  - **Sprint 2 yangi:** `WorkSession` (kel/ket), `JarimaRule` + `JarimaRecord` (kech qolish)
  - **Sprint 4 yangi:** `KpiRule` (tier-based foiz), `KpiPlan` (per-manager/company), `FilterPreset` (saqlanadigan filtr)
  - **Sprint 5 yangi:** `SmartPlaylist` (haftalik avtomat), `WeeklyAward` (Voice Award)
  - **Sprint 6 yangi:** `LeadAssignment` (cross-potok history), `KnowledgeArticle`, `CourseTariff`, `OfficeRegion` (geo), `TwoFactorAuth`
  - Kompaniyada `topPerformerPlaybook`, `objectionLibrary`, `smartTrackers` — JSON fieldlar, avtomatik yangilanadi

**Root-level skriptlar (backend/):** `amocrm-refresh-token.js`, `boost-batch.js`, `ingest-finished-batch.js`, `megajob.js`, `reanalyze-*.js`, `run-parallel-batches.js`, `run-batch-scheduler.js`, `run-guardian.js`, `seed-test-and-sync.js`, `sync-from-apr10.js`, **`seed-criteria-weights.ts`** (audit vaznlari), **`seed-default-audit-stages.ts`** (Sapronova 7+1), **`transcribe-meeting.ts`** (yig'ilish videolarini Yandex deferred STT bilan) — batch processing, sync, va audit seed yordamchilari.

## Frontend (`frontend/`)

**Stack:** React 18, Vite, TypeScript, Tailwind CSS, React Router 6, TanStack Query 5, axios, react-hot-toast, recharts, lucide-react, react-markdown, react-quill, date-fns, @xyflow/react.

**Skriptlar:**
- `npm run dev` — Vite dev server (`http://localhost:5173`)
- `npm run build` — `tsc && vite build`
- `npm run preview` / `npm test`

**Tuzilma:**
- `src/App.tsx` — QueryClient (staleTime 5 min, retry 1) + AuthProvider + Toaster
- `src/router/index.tsx` — BrowserRouter, `ProtectedRoute` / `PublicRoute`, role-based landing (sotuvchi → `/audio`, admin/ROP → `/sales`)
- `src/pages/` — feature bo'yicha: audio, sales, audit, clients, rating, summaries, managers, voronka, coach, exam, practice, benchmark, rivals, leads, knowledge (objections + trackers + **articles**), playlists, search, scenario, scripts, design-system, profile, admin, **work-control**, **jarima**, **kpi**, **followup**, **training**, dashboard
- Yangi admin sahifalar (Sprint 1-6): `/admin/audit-templates`, `/admin/tariffs`, `/admin/office-regions`, `/managers/amocrm-status`
- `src/components/layout/MainLayout.tsx` — shell (sidebar + asosiy ekran)
- `src/store/authStore.tsx` — AuthContext (company / manager role ajratiladi)
- `src/services/` — API client (axios wrappers)
- `src/hooks/`, `src/utils/`, `src/types/`

## Demo navigatsiya

Mijoz demo uchun marshrut `client-presentation.md`'da — asosiy sahifalar: `/`, `/deals`, `/re-engagement`, `/recycling`, `/audio/<id>`, `/leads/<id>`, `/managers/<id>/detail`, `/knowledge/objections`, `/playlists`, `/search`.

## Til va madaniy kontekst

- Kod, commit'lar, UI, AI promptlari — aralash **O'zbek + Rus** (code-switching — O'zbekiston sotuv bozorining tabiiy tili).
- Yozma muloqot odatda O'zbek tilida (foydalanuvchi va Claude orasida ham).
- AI tahlil promptlarida "O'zbek madaniyati" e'tiborga olinadi (masalan: "hozir kerak emas" = "keyin" = 3-6 oyga recycle, bosim = aloqa yo'qotish).

## Ish oqimi va diqqat

- Loyiha statuslari va bosqichlari `plans.md` + `docs/video-edits-plan-v2.md`'da kuzatiladi — o'zgartirishlardan oldin qaysi BOSQICH'da ekanini tekshirib ko'ring.
- Sprint 1-6 (2026-05-14): `docs/CHANGELOG-2026-05-14.md` — 44 EDIT-IDning to'liq ro'yxati va commit'lar.
- Backend o'zgarishlar ko'pincha Prisma migration talab qiladi (`prisma/migrations/`).
- Lokal dev'da `DISABLE_SCHEDULER=1 DISABLE_TELEGRAM=1` qo'yish — prod Telegram bot va cron'larga tegmaslik uchun.
- **Yangi kill-switchlar (Sprint 1-6):**
  - `DISABLE_DAILY_REPORTS=1` — 20:10/11/12/13 cron'larni o'chiradi
  - `DISABLE_JARIMA_CRON=1` — 20:30 jarima cron'ni o'chiradi
  - `DISABLE_WEEKLY_PLAYLISTS=1` — yakshanba 22:00 playlists+awards cron
- AmoCRM token refresh — `amocrm-refresh-token.js` skript bilan, yoki prod scheduler avtomatik.
- Audio fayllar `.mp3` — `.gitignore` orqali commit'ga kirmaydi. Test uchun `uploads/` ham ignore'da.
- Katta batch qayta tahlillar (`reanalyze-*.js`, `run-parallel-batches.js`) Claude/Gemini API rate limitiga sezgir — `megajob.js` / `boost-batch.js` parallel'likni boshqaradi.
- **Audit weighted score:** Yangi pravkada `CriteriaCategory.weight × Criteria.weight` ishlatiladi. `seed-default-audit-stages.ts` + `seed-criteria-weights.ts` orqali Sapronova default'lari qo'yiladi.

## Atrof-muhit

- `.env` (commit qilinmagan) — `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `FRONTEND_URL`, AmoCRM OAuth secrets, Google Cloud credential path, Anthropic/Gemini API kalitlari, **Yandex SpeechKit kalitlari** (`YANDEX_API_KEY`, `YANDEX_FOLDER_ID`, `YANDEX_STORAGE_KEY_ID`, `YANDEX_STORAGE_SECRET`, `YANDEX_BUCKET`).
- **Sprint 1-6 yangi env:**
  - `MIN_AVG_CHECK_AMOUNT=500000` — o'rtacha chek threshold (EDIT-002)
  - `DISABLE_DAILY_REPORTS=1` / `DISABLE_JARIMA_CRON=1` / `DISABLE_WEEKLY_PLAYLISTS=1` — kill-switchlar
- Google Cloud service account kalitlari (DIQQAT, repo'da — prod'da rotate qilinadi):
  - `backend/verdant-coyote-469517-e4-c692360f5a02.json`
  - `backend/big-quanta-469517-h6-55280c39d520.json` — `GOOGLE_APPLICATION_CREDENTIALS` shu faylga ishora qiladi (prod yo'li `/var/www/osiyoismoilovasalesai-backend/big-quanta-469517-h6-55280c39d520.json`, lokalda `backend/` ichida)
- Deploy: backend Dockerfile + `ecosystem.config.js` (PM2); frontend `vercel.json` (Vercel).
- **Prod server:** `root@157.180.46.214` (Hetzner Ubuntu 24.04). Backend path: `/var/www/osiyoismoilovasalesai-backend/`. Frontend: `/var/www/osiyoismoilovasalesai-frontend/`. PM2'da `dildorasalesai-backend` va boshqa client-specific instance'lar.
