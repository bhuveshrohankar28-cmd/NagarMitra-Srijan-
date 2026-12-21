# NagarMitra — Civic Grievance Classifier, Triage & GIS Command Platform

NagarMitra is a civic issue reporting and municipal case-management platform for Vidarbha. Citizens submit multilingual reports with a location and optional photo; officials review, route, and update reports through a map-based command console.

## Project Overview

| Core feature | What it provides |
|---|---|
| Multilingual Citizen Reporting | Accepts issue descriptions in English, Hindi, Hinglish, and Marathi, with location and optional photo evidence. |
| Automated Civic Triage & Priority Scoring | Classifies reports, recommends one of five municipal departments, and assigns P1/P2/P3 priority and an estimated response window. |
| Tracking Receipt & Public Status Portal | Issues a tracking code and presents a public-safe report summary and status timeline. |
| Government GIS Command Console | Shows reports on an interactive map with status, priority, date, and department workflows. |
| Role-Based Access & Audit Logging | Uses Supabase Auth, `public.profiles` roles, RLS policies, report status history, and an `audit_logs` table. |

## Live Demo & Judge Quick-Test Guide

Live URL: [https://nagar-mitra-ai.vercel.app](https://nagar-mitra-ai.vercel.app)

1. **Citizen Grievance Submission (`/report/new`)**: Submit a multilingual complaint in English, Hindi, Hinglish, or Marathi with a Vidarbha location to see real-time AI department routing, SLA estimation, and `P1`/`P2`/`P3` priority scoring.
2. **Public Status Tracking (`/track`)**: Enter the generated `TRK-XXXX-XXXX` receipt code to view the public-safe status timeline.
3. **Government GIS Command Console (`/government/login`)**: Log in to view reports on the interactive Leaflet map, filter by ward or priority, and observe 72-hour Ward Hotspot escalations.

## Tech Stack & High-Level Architecture

### Frontend

| Technology | Version / role |
|---|---|
| Next.js App Router | 16.2.11; route pages, Server Actions, and Route Handlers. |
| React | 19.2.4; interactive forms, tracking views, and the government console. |
| TypeScript | 5.x; application and domain types. |
| Tailwind CSS | 4.x; application styling. |
| Leaflet | 1.9.4; interactive location and report maps. |

### Backend / Database

| Technology | Role |
|---|---|
| Next.js Server Actions / Route Handlers | Report and government mutations plus the audio transcription HTTP endpoint. |
| Supabase Auth | Government account sign-in and session handling. |
| PostgreSQL | Reports, profiles, departments, evidence metadata, triage results, and status history. |
| Row Level Security | Policies define access to exposed tables and explicitly deny anonymous access to report contact rows. |

### Cloud / AI Integrations

| Technology | Role |
|---|---|
| Cloudinary | Server-signed image uploads; report rows store the returned evidence URL. |
| Google Gemini | Structured multilingual triage and optional image-aware report analysis. |
| Groq | AI failover provider and audio transcription provider. |
| Deterministic triage | Rules-based fallback for department, severity, priority, and summary when AI providers fail. |

```text
Citizen Portal ─────────┐
                        ├──> Next.js App Router
Government GIS Console ┘      ├── Server Actions
                               ├── /api/transcribe
                               ├── Supabase Auth + PostgreSQL + RLS
                               └── Cloudinary image uploads
```

Gemini analysis can include an attached image. If Gemini is unavailable, the analysis adapter tries Groq and then a deterministic rules-based triage path.

## Project Structure

```text
src/
├── app/
│   ├── (government)/
│   │   └── government/
│   │       ├── dashboard/
│   │       │   └── page.tsx
│   │       ├── login/
│   │       │   └── page.tsx
│   │       └── reports/
│   │           └── [reportId]/
│   │               └── page.tsx
│   ├── (public)/
│   │   ├── map/
│   │   │   └── page.tsx
│   │   ├── report/
│   │   │   ├── new/
│   │   │   │   └── page.tsx
│   │   │   └── success/
│   │   │       └── [trackingCode]/
│   │   │           └── page.tsx
│   │   └── track/
│   │       ├── [trackingCode]/
│   │       │   └── page.tsx
│   │       └── page.tsx
│   ├── api/
│   │   └── transcribe/
│   │       └── route.ts
│   ├── favicon.ico
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── features/
│   ├── ai-analysis/
│   │   ├── application/
│   │   │   ├── ports/
│   │   │   │   └── report-analysis-provider.ts
│   │   │   └── use-cases/
│   │   │       └── analyze-report.use-case.ts
│   │   ├── domain/
│   │   │   ├── deterministic-triage.ts
│   │   │   ├── normalize-triage-fields.ts
│   │   │   ├── report-analysis.schema.ts
│   │   │   ├── report-analysis.types.ts
│   │   │   └── reported-duration.ts
│   │   └── infrastructure/
│   │       ├── providers/
│   │       │   ├── fallback-report-analysis.provider.ts
│   │       │   ├── gemini-report-analysis.provider.ts
│   │       │   └── groq-report-analysis.provider.ts
│   │       ├── GeminiReportAnalysisAdapter.ts
│   │       └── ai-provider.factory.ts
│   ├── duplicate-detection/
│   │   ├── application/
│   │   │   ├── DuplicateScoringEngine.ts
│   │   │   └── WardHotspotRadar.ts
│   │   └── domain/
│   │       └── ward-hotspot.ts
│   ├── government-management/
│   │   ├── application/
│   │   │   └── NotificationDispatcher.ts
│   │   ├── domain/
│   │   │   └── government-authorization.ts
│   │   └── presentation/
│   │       ├── AuditHistoryTimeline.tsx
│   │       ├── DepartmentAssignmentCard.tsx
│   │       ├── ExecutiveSummaryModal.tsx
│   │       ├── GovernmentCommandConsole.tsx
│   │       ├── GovernmentDashboardHeader.tsx
│   │       ├── LoginForm.tsx
│   │       ├── ProgressNoteCard.tsx
│   │       ├── RealtimeDashboardListener.tsx
│   │       ├── StatusUpdateCard.tsx
│   │       ├── authActions.ts
│   │       ├── exportActions.ts
│   │       └── managementActions.ts
│   ├── reporting/
│   │   ├── application/
│   │   │   ├── SubmitReportUseCase.ts
│   │   │   └── TriageReportPreviewUseCase.ts
│   │   ├── domain/
│   │   │   ├── generateTrackingCode.ts
│   │   │   └── vidarbha-coordinates.ts
│   │   ├── infrastructure/
│   │   │   ├── GroqAudioTranscriptionService.ts
│   │   │   └── cloudinary.service.ts
│   │   └── presentation/
│   │       ├── CitizenTriageReceipt.tsx
│   │       ├── LocationMapPicker.tsx
│   │       ├── SubmissionForm.tsx
│   │       ├── VoiceComplaintInput.tsx
│   │       ├── actions.ts
│   │       └── validationSchema.ts
│   └── tracking/
│       ├── application/
│       │   └── GetPublicTrackingViewUseCase.ts
│       └── presentation/
│           ├── PublicMapView.tsx
│           ├── TrackSearchClient.tsx
│           └── TrackingDetailsClient.tsx
├── shared/
│   ├── application/
│   │   └── ports/
│   │       └── ReportAnalysisProvider.ts
│   ├── domain/
│   │   ├── Result.ts
│   │   └── types.ts
│   ├── infrastructure/
│   │   ├── notifications/
│   │   │   └── NotificationService.ts
│   │   └── supabase/
│   │       ├── admin.ts
│   │       ├── client.ts
│   │       ├── config.ts
│   │       ├── server.ts
│   │       └── url.ts
│   └── presentation/
│       ├── components/
│       │   ├── InteractiveMap.tsx
│       │   ├── LanguageToggle.tsx
│       │   └── PublicNavigation.tsx
│       ├── i18n/
│       │   ├── i18nContext.tsx
│       │   ├── language-storage.ts
│       │   └── translations.ts
│       └── map-tiles.ts
└── middleware.ts

supabase/
├── migrations/
│   ├── 20261208090000_initial_schema.sql
│   ├── 20261208090500_security_rls_policies.sql
│   ├── 20261209084941_add_civic_triage_and_ward_hotspot.sql
│   └── 20261209102904_fix_report_department_rpc_type.sql
├── seed.sql
└── seed_demo.sql
```

## Data Flow & Triage Pipeline

1. A citizen enters a description and location, optionally pins coordinates, and may attach a photo. The form supports English, Hindi, Hinglish, and Marathi input.
2. When online, selecting a photo calls a Server Action that uploads it to Cloudinary and returns its URL. The form can also retain an offline image locally for later sync.
3. The triage preview analyzes the description, location, and selected category. On final submission, the server validates the form, resolves coordinates, and generates a `TRK-XXXX-XXXX` tracking code before running report analysis.
4. The analysis adapter attempts Gemini (including the attached image when available), then Groq, then deterministic triage. It returns category, severity, priority, department recommendation, ward/locality details, bilingual summary, and estimated SLA.
5. The ward hotspot radar compares open reports from the prior 72 hours. Matching repeat reports can escalate a P2 report to P1; potential duplicate matches are saved as suggestions and do not suppress the submission.
6. The `create_citizen_report_transaction` PostgreSQL function creates the report and initial public status history atomically. Contact information and AI analysis are stored in their separate tables; an uploaded evidence URL is recorded after the report is created.
7. The Government GIS Command Console loads report coordinates and details, and listens for report-table changes to refresh its feed. Citizens can use the tracking code to view the public report and public timeline.

## Configuration & Environment Variables

Copy `.env.example` to `.env.local` and fill in the values needed for the integrations you enable. A `NEXT_PUBLIC_` value is included in client-side code and is visible to site visitors; never put a production secret in one.

| Variable | Type | Requirement | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL | Required | Supabase project endpoint used by browser and server clients. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key string | Required unless the legacy key below is set | Preferred Supabase client key. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public key string | Legacy alternative | Used when the publishable-key variable is not set. |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret string | Needed for privileged server operations | Server-side administrative access; keep out of browser bundles. |
| `GEMINI_API_KEY` | Secret string | Optional | Enables Gemini report analysis and image-aware analysis. |
| `GROQ_API_KEY` | Secret string | Optional | Enables Groq analysis and audio transcription fallback. |
| `AI_API_KEY` | Secret string | Optional legacy alias | Alternate Gemini API key name used by the analysis adapter. |
| `GEMINI_MODEL` | Model name | Optional | Gemini analysis model; code default is `gemini-2.5-flash`. |
| `AI_MODEL` | Model name | Optional legacy alias | Alternate Gemini model setting. |
| `GROQ_MODEL` | Model name | Optional | Groq model; template default is `openai/gpt-oss-120b`. |
| `EMBEDDING_MODEL` | Model name | Optional | Gemini embedding model; template default is `gemini-embedding-001`. |
| `AI_REQUEST_TIMEOUT_MS` | Integer (milliseconds) | Optional | AI provider timeout setting. |
| `AI_MAX_PRIMARY_ATTEMPTS` | Integer | Optional | Primary-provider attempt limit in the AI provider factory. |
| `AI_MAX_FALLBACK_ATTEMPTS` | Integer | Optional | Secondary-provider attempt limit in the AI provider factory. |
| `CLOUDINARY_CLOUD_NAME` | String | Required for Cloudinary uploads | Cloudinary account name used by the server-side uploader. |
| `CLOUDINARY_API_KEY` | Secret credential | Required for Cloudinary uploads | Cloudinary API key used to sign image uploads. |
| `CLOUDINARY_API_SECRET` | Secret credential | Required for Cloudinary uploads | Server-only signing secret. |
| `NEXT_PUBLIC_DEMO_ADMIN_EMAIL` | Public email string | Optional | Prefills the government login email; enter the password manually. |
| `NOTIFICATION_WEBHOOK_URL` | URL | Optional | Optional notification webhook destination. |
| `RESEND_API_KEY` | Secret string | Optional | Enables Resend email notifications. |
| `RESEND_FROM_EMAIL` | Email address | Optional with Resend | Sender address for Resend; it must be verified with that provider. |
| `DUPLICATE_RADIUS_METERS` | Number (meters) | Optional | Maximum geographic radius used by duplicate scoring. |
| `DUPLICATE_TIME_WINDOW_DAYS` | Number (days) | Optional | Time-window parameter used by duplicate scoring. |
| `DUPLICATE_SCORE_THRESHOLD` | Decimal (0–1) | Optional | Minimum duplicate score for a suggestion. |

AI credentials are optional because the analysis adapter has a deterministic fallback. Image uploads require `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.

## Setup & Local Installation

1. Clone the repository and open its root in PowerShell:

   ```powershell
   git clone https://github.com/maheshugle01/NagarMitra-AI.git
   Set-Location NagarMitra-AI
   ```

2. Install the locked dependencies:

   ```powershell
   npm install
   ```

3. Create `.env.local` from the template only if the file does not already exist:

   ```powershell
   if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
   ```

   Set `NEXT_PUBLIC_SUPABASE_URL` and either `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Add the Cloudinary and AI keys for those integrations.

4. Create a Supabase project. In its SQL Editor, run the contents of these migration files one at a time, in chronological order:

   1. `supabase/migrations/20261208090000_initial_schema.sql` — extensions, enums, tables, indexes, and initial report RPC.
   2. `supabase/migrations/20261208090500_security_rls_policies.sql` — RLS and storage policies.
   3. `supabase/migrations/20261209084941_add_civic_triage_and_ward_hotspot.sql` — department routing, triage fields, priority, and hotspot support.
   4. `supabase/migrations/20261209102904_fix_report_department_rpc_type.sql` — final report RPC signature/type correction.

   The optional demo dataset is in `supabase/seed_demo.sql`.

5. Provision an official account:

   - Create or invite the user through Supabase Auth.
   - In `public.profiles`, create or update a row whose `id` matches that Auth user's UUID. `full_name` is required; set `role` to `'admin'::government_role` and `department_id` to `NULL` for an administrator.
   - Do not grant roles from editable user metadata. If the application must recover a missing profile, its status action accepts only a trusted `app_metadata.role` and needs the server-only `SUPABASE_SERVICE_ROLE_KEY`.

6. Start the development server:

   ```powershell
   npm run dev
   ```

   On Windows, if Turbopack reports an `EPERM` or dev-lock error, stop the existing dev server and use the Webpack fallback shown below.

## Scripts & Common Troubleshooting

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js development mode (`next dev`). |
| `npx next dev --webpack` | Start development mode with Webpack when Windows Turbopack reports an `EPERM`/lock error. |
| `npm run build` | Create the production build. |
| `npm start` | Serve the production build. |
| `npm run lint` | Run ESLint. |
| `npm run check-types` | Run the TypeScript compiler without emitting files. |
| `npm test` | Run the Vitest suite. |

| Symptom | Checks and resolution |
|---|---|
| Windows Turbopack `EPERM` or lock error | Stop the existing Next.js dev server so it releases `.next` locks, then run `npx next dev --webpack`. Do not remove a lock while a server is still running. |
| Supabase hostname fails DNS resolution | Confirm `NEXT_PUBLIC_SUPABASE_URL` matches the project URL in Supabase. If Windows cannot resolve the host, check the network/DNS configuration; using Cloudflare DNS `1.1.1.1` is one resolver option, then retry the connection. |
| Cloudinary upload fails | Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `.env.local`, then restart the dev server. |
| Government login works but report access or updates fail | Confirm the Auth user has a matching `public.profiles.id` and an authorized `government_role`. For an administrator, use `admin`; privileged profile recovery also requires trusted `app_metadata.role` and the server-side service-role key. |
| AI provider unavailable | Check `GEMINI_API_KEY` and `GROQ_API_KEY`. Without a working provider, submissions can use the deterministic triage fallback; provider-only features such as Gemini image analysis will not be available. |
