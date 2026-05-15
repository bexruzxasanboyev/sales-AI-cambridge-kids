# SalesAI - AmoCRM / Vision Project Guidelines

This file contains team-shared architecture, conventions, workflows, and repo guidance for the SalesAI project. It is committed to the repository and serves as the single source of truth for the development environment.

## 1. Project Purpose & Context
SalesAI is an AI-powered sales call analysis platform targeting the Uzbekistan market. It integrates with CRMs (AmoCRM, Bitrix24), transcribes audio using Yandex STT or Gemini STT, analyzes calls using Claude/Gemini, and sends coaching feedback via Telegram.
- **Language Context:** The system handles conversations that frequently mix Uzbek and Russian (code-switching). Prompts, business logic, and UI often reflect this cultural context.
- **Code & Commits:** Code comments, prompt texts, and UI can be a mix of Uzbek and Russian. Technical names (variables, classes) should be in English.

## 2. Tech Stack & Environment
### Backend (`backend/`)
- **Runtime:** Node.js, TypeScript (`ts-node` for dev).
- **Framework:** Express.
- **Database:** PostgreSQL via Prisma ORM.
- **Testing:** Vitest.
- **Key Dependencies:** `@google/genai`, `@google-cloud/*`, `aws-sdk`, `openai`, `node-telegram-bot-api`.

### Frontend (`frontend/`)
- **Framework:** React 18, Vite.
- **Styling:** Tailwind CSS.
- **Routing:** React Router v6.
- **State/Fetching:** TanStack Query v5.
- **Testing:** Vitest, React Testing Library.

## 3. Core Architecture & Concepts
### 3.1. Layered Agent System
The core AI analysis is divided into "Layers" inside `backend/src/agents/`:
- **Layer 1 & 2:** Collection & Quality (Pattern miner, validator)
- **Layer 3:** Intelligence (Benchmark, strategist)
- **Layer 4-6:** Delivery, Advanced, Meta.

### 3.2. Audio Processing Pipeline
- **Ingestion:** Handled via `processor.ts`.
- **Transcription (STT):** `call-transcriber.ts` uses Yandex STT.
  - **Deferred STT (v2):** Used for batch processing of sales calls as it is more cost-effective (`yandex-stt-deferred.ts`).
  - **Streaming STT (v3):** Used for real-time or interactive tasks (exams, practice).
- **Analysis:** After STT, Gemini Flash or Claude is used for diarization, transcription refinement, and QA analysis.

### 3.3. CRM Sync & Automation
- **AmoCRM/Bitrix Sync:** Custom services handle OAuth, fetching leads, notes, and updating custom fields.
- **Schedulers/Cron:** Found in `scheduler.ts`, handles daily/weekly reports, top-performer playbook generation, and objection library updates.

## 4. Development Workflows
### 4.1. Local Development
- **Start Backend:** `cd backend && npm run dev`
- **Start Frontend:** `cd frontend && npm run dev`
- **Safety Flags:** ALWAYS run the local backend with `DISABLE_SCHEDULER=1` and `DISABLE_TELEGRAM=1` in your local `.env` to avoid interfering with production cron jobs or spamming production Telegram channels.

### 4.2. Database & Migrations
- The Prisma schema (`backend/prisma/schema.prisma`) is the source of truth for the DB.
- Generate client: `npm run prisma:generate`
- Apply migrations locally: `npm run prisma:migrate`
- If you modify the database structure, you MUST create a new migration.

### 4.3. Script Execution
- Root-level and `backend/src/` scripts (like `megajob.js`, `run-batch-scheduler.js`, `amocrm-refresh-token.js`) are heavily used for batch processing and backfilling. Be mindful of API rate limits (Claude/Gemini/Yandex) when running these.

## 5. Coding Style & Conventions
- **Typing:** Strict TypeScript is mandatory. Avoid `any`, use explicit interfaces/types.
- **Error Handling:** In Express routes, wrap async logic in the custom `asyncHandler` and handle specific errors centrally (`errorHandler.ts`).
- **Modularity:** Keep controllers lean. Put complex business logic in `services/` or `agents/`.
- **Testing:** When making changes to complex logic (like parsers or agent layers), write or update corresponding Vitest tests.

## 6. Secrets & Infrastructure
- **DO NOT** commit `.env` files.
- Google Cloud Service Account JSONs exist in the repository for specific reasons but treat them carefully.
- Audio files (`.mp3`, `.ogg`) and upload folders should remain in `.gitignore`.
