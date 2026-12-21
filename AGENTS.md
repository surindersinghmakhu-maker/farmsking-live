# FarmsKing Agents Rules

## 0. Verification, Objective Truth & Autonomous Execution
- **Verify First**: Check codebase, schemas (`schema.prisma`), and APIs before editing. State technical flaws directly with zero sycophancy.
- **Autonomous Execution**: Proceed autonomously without asking trivial "Yes/Allow/Submit" confirmations. Preserve working APIs, schemas, and real data.

## 1. 100% Pure Easy English UI Standard
- All user-facing UI copy, buttons, headings, badges, modals, and system messages MUST be in **100% pure, simple, easy-to-read English**.
- **No Vernacular in Core UI**: Never hardcode Punjabi/Hindi subtitles in the main UI. Only the dedicated **Language Selector Box** (e.g., `[ EN | PA | HI ]`) may show regional scripts.

## 2. 100% React + Mobile App, Web Mobile & PC Web Parity
- Build everything in **100% React / Expo React Native**.
- Every UI change, modal, and layout must work cleanly on **Native Mobile (Android/iOS)**, **Web Mobile (`<768px`)**, and **Desktop Web (`>=768px`)** with zero overlap or clipping.

## 3. Statutory Confidentiality & Legal Alignment
- Never commit internal legal docs, personal KYC, SH-4, or resolutions to public code/web bundles (keep in `Govt/docs`, gitignored).
- All public legal/billing/contact info must match: `FARMSKING TECHNOLOGIES PRIVATE LIMITED`, Regd. Office: `C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab`, CIN: `U62013PB2026PTC070389`, PAN: `AAHCF3566C`, TAN: `AMRF11527F`, within e-MoA objects (AI Crop Doctor, Live Mandi, E-commerce, Satellite Telemetry).

## 4. Mandatory A4 Page Setup (PDFs & Print)
- Every PDF, invoice, receipt, report, or printable format must strictly use **A4 (`210mm × 297mm`)** with `@page { size: A4; margin: 12mm 15mm; }` and `page-break-inside: avoid`. No US Letter or arbitrary sizes.

## 5. Master Guidelines & UI/UX Standard
- Follow `PROJECT_RULES.md` as master specification.
- **Super-Premium ISO UI**: Deep obsidian/slate (`#090e17`, `#0f172a`) + crisp light mode, glassmorphic cards, Manrope font, ISO 9001/27001 seals, zero truncation, smooth scrolling.

## 6. No Automatic Live Deployments
- NEVER run `npm run deploy` or `git push hostinger` automatically. Deploy **ONLY** on explicit user order (e.g., `npm run deploy`, `live deploy kro`). Verify locally (`localhost:8081`, `8082`, `3000`) first.

## 7. Two Distinct Farmer Plan Models
1. **Farmer Plan**: Farm records, crop logs, acreage, yield, daily expenses, digital bahi-khata, Arhtiya interest, mandi records.
2. **Crop Care Plan**: Certified Crop Doctor / Advisor consultation plans, spray schedules, disease diagnosis, and treatments.

## 8. Strict Admin Separation
- NEVER bundle Admin Portal / Admin Dashboard into `frontend` or mobile app. Admin stays strictly in `admin/` (`admin.farmsking.in` / `localhost:8082`).

## 9. Release Short Codes (`AAB`, `MYTEST`, `LOCALAAB`, `EASAAB`, `OTA`)
- **`AAB` / `PLAY RELEASE`**: Verify `npx expo export -p android` -> exclude Admin/Nursery -> minimal size -> local `npm run build:aab:local` (JDK 17 + `D:\Android\Sdk`, fallback EAS) -> copy to `d:\farmsking\frontend\farmsking-release.aab` -> upload to Play Console Internal Testing first -> **reply in Punjabi only (no `.mp4` links)**.
- **`MYTEST`**: Same local `.aab` build -> upload **ONLY** to Internal Testing (`scamakhu4@gmail.com`) -> **reply in Punjabi only (no `.mp4` links)**.
- **`LOCALAAB`**: Local `.aab` build + copy to `d:\farmsking\frontend\farmsking-release.aab` only.
- **`EASAAB` / `EAS MYTEST`**: EAS cloud `.aab` build + upload to Play Console.
- **`OTA`**: Run Android OTA update (`EXPO_ROUTER_DISABLE_RN_NAVIGATION_CHECK=1` + `npx eas-cli update --channel production --environment production --platform android --message "..." --non-interactive` in `frontend/`).

## 10. `NATIVE POLISH` & Proactive UI Advisory
- On UI/screen redesign or layout tasks, proactively advise/apply the saved Editors' Choice Native UI standard (`d:\farmsking\.gemini\prompts\native_ui_editors_choice.md`): 8px grid, 44px touch targets, zero-overflow (`flex: 1, minWidth: 0`), dark/light contrast, complete loading/empty/error states.

## 11. Conditional Per-Item Copy-Paste Prompts
- Show separate per-option fenced copy-paste prompts **ONLY** when the user asks for advice/suggestions or invokes `/plan`. Never append unsolicited prompts to normal coding replies.

## 12. Explicit-Only `.aab` / `.apk` Builds & Permanent `.aab` Standard
- **Never auto-build `.aab`/`.apk`**: Build only when explicitly ordered (`AAB`, `LOCALAAB`, `MYTEST`, `APK`, `aab file banao`).
- **Permanent `.aab` Standard**: Always exclude Admin & Nursery (`NurseryOwnerDashboardView.native.tsx`, `nursery.native.tsx`, `.easignore`), keep minimal size (`enableProguardInReleaseBuilds=true`, `enableShrinkResourcesInReleaseBuilds=true`, `armeabi-v7a,arm64-v8a`), and generate English Play Store Release Notes (`frontend/RELEASE_NOTES.txt` + in reply).

## 13. Fast & Low-Credit Execution Standard
- **Targeted Reads Only**: Locate with `Select-String` first; read only the exact needed line range (`<100` lines), never whole large files.
- **Batch Tool Calls & Edits**: Run independent searches/reads in parallel and combine multiple edits to the same file into one `edit_file` (`Edits: [...]`) call.
- **Fast Default Verification**: Run `tsc --noEmit` only for regular edits. Do **NOT** run slow `expo export -p android` or `expo export -p web` unless explicitly asked or building `.aab`/release.
- **No Unnecessary Subagents**: Execute `<5`-step tasks directly without spawning subagents.
- **Concise Replies**: Keep responses brief and direct (3–6 lines) unless detailed output is requested.

## 14. Permanent Auto-OTA Rule on Live Deploy
- Whenever the user explicitly orders `npm run deploy` (or a live update) and `frontend/` has changes, ALWAYS publish the Android OTA update (`--channel production --environment production --platform android`, with `EXPO_ROUTER_DISABLE_RN_NAVIGATION_CHECK=1` and `app.json` `runtimeVersion` matching `android/app/src/main/res/values/strings.xml`) alongside the Web/Backend deployment so Web and Mobile App stay in sync.
- Do NOT run OTA on regular local edits (only on `deploy` / `OTA` orders). If native modules/permissions changed, note clearly that a fresh `.aab` build is also required (only build `.aab` when ordered per Rule 12).

## 15. Permanent Versioning Rule (OTA vs `.aab`)
- **`MAJOR.MINOR.PATCH` (`app.json` `version` + OTA message / release notes):**
  - **Every OTA update:** increment **PATCH** (`3.0.0` → `3.0.1` → `3.0.2`).
  - **Every `.aab` build:** increment **MINOR** and reset **PATCH** to `0` (`3.0.x` → `3.1.0` → `3.2.0`), and increment `android.versionCode`.
  - **MAJOR (`3` → `4`):** change **ONLY** when the developer explicitly orders a major version bump.
- **CRITICAL `runtimeVersion` Safeguard:** Never change `app.json` `runtimeVersion` during an OTA-only update, because installed Android binaries only accept OTAs whose `runtimeVersion` exactly matches `android/app/src/main/res/values/strings.xml` (`expo_runtime_version`). Bump `runtimeVersion` + `strings.xml` **together ONLY when building a fresh `.aab`** (matching the new `MAJOR.MINOR.0`).

## 16. Auto-Sync Legal Policies (Terms & Conditions + Privacy Policy)
- Whenever a new feature changes data collection, permissions, payments, subscriptions, AI/advisory scope, or user obligations, **update `frontend/app/terms.tsx` and `frontend/app/privacy-policy.tsx`** (and update the `Last Updated` month/year) in the same session so policies always match live product behavior.

## 17. Team-Grade Documentation, Comments & Professional Standards
- Write clear, concise English comments explaining **why** non-obvious business rules, security checks, and state transitions exist so any future team member can onboard quickly.
- Keep code strictly typed (`tsc --noEmit` / `nest build`), zero hardcoded secrets/bypass accounts, zero dead code, and consistent error/loading/empty states across Web Mobile, Desktop Web, and Native Mobile.

## 18. Public vs Role-Scoped Legal Pages (Terms & Privacy Policy)
- **Logged-Out / Public Website (`!user`):** Show only general open-user Terms & Conditions and Privacy Policy with public navigation (`PublicHeader` / `PublicBottomNav`).
- **Logged-In Users (`!!user`):** ALWAYS render Terms, Privacy Policy, Refund Policy, Shipping Policy, Contact Us, and Order Tracking as **in-app scrollable screens with a Back button** (NEVER show the public website menu bar to logged-in users). Tailor legal notices and policy scope strictly to the **active selected role** (`FARMER`, `GARDENER`, `FARM_ADVISOR` / `GARDEN_ADVISOR`, `SELLER`, `CUSTOMER`).

## 19. Role-to-Home-Page File Map & Clarification Rule
- Use this exact mapping whenever editing a role's Home Page or Dashboard:
  - **Gardener Home / Garden Dashboard** → `frontend/components/dashboards/GardenerDashboardView.tsx`
  - **My Garden Tab** → `frontend/app/(user)/(tabs)/garden/index.tsx`
  - **Farmer Home / Farmer Dashboard** → `frontend/components/dashboards/FarmerDashboardView.tsx`
  - **Garden Consultant Home** → `frontend/components/dashboards/GardenAdvisorDashboardView.tsx`
  - **Crop Doctor / Farm Advisor Home** → `frontend/components/dashboards/AdvisorDashboardView.tsx`
- **Ask When Ambiguous:** If the user mentions `"home page"` (or a shared screen) without specifying whether it is for **Farmer, Gardener, Garden Consultant, Crop Doctor, Customer, or Admin**, ALWAYS ask the user to clarify which role/page they mean before making any edits.

## 20. Master Project Audit Short Code (`audit`)
- Whenever the user writes **`audit`** (or requests a full project audit), read `d:\farmsking\.gemini\prompts\audit.md` and execute all 9 audit checks systematically, fixing safe non-breaking issues immediately and providing separate per-item copy-paste prompts for any remaining changes.

## 21. Mandatory Web + Native App Sync (Unless Explicitly Scoped)
- Every UI, feature, or bugfix change MUST be applied to **both Web and Native Mobile App** together (including any platform-specific `.tsx`, `.web.tsx`, or `.native.tsx` files), **unless** the user explicitly specifies `"only on web"` or `"only on native/app"`.
- If the user says `"only here"` / `"only web"` / `"only app"`, apply the change **only** to that specified platform; otherwise always update **both**.

## 22. Mandatory Multi-Language (`EN` / `PA` / `HI`) Support on All New UI & Features
- Whenever any new screen, component, modal, alert, button, or feature is built in `frontend/`, wire all user-facing strings through `useLanguage()` (`t(...)`) and add complete **English (`en`)**, **Punjabi (`pa`)**, and **Hindi (`hi`)** translations in `frontend/src/constants/translations.ts` at the same time.
- **Default Language Strictly English:** Always keep **English (`en`)** as the strict default language (per Rule 1); Punjabi and Hindi must activate dynamically when selected by the user via the Language Selector (`language-context.tsx`), with zero layout clipping or text overflow across Web and Native Mobile App.

## 23. Clean Punjabi-First Chat Replies (No Code / System Clutter)
- In normal chat replies to the user, respond in **clean, simple Punjabi** with **only the essential points** (what was done, status, and any required next step).
- **Never show raw code snippets, system internals, or web/React code blocks** in chat replies unless the user explicitly asks to see code (or asks for copy-paste prompts under Rule 11). Keep replies concise, human-readable, and free of technical clutter.

## 24. Global Notifications Standard (All Roles & Apps)
- **Hide Read Notifications:** Notifications already marked read (`isRead === true`) MUST be hidden from the notifications list across all roles and apps (`frontend` and `admin`).
- **Direct Chat Navigation:** Tapping any chat notification (`ADVISOR_MESSAGE` / `WHATSAPP_CHAT`) MUST immediately mark it read and open the chat thread directly.
- **Mandatory Crop Name:** Every crop-related notification or chat notification MUST include the related `cropName` in both `data` and visible notification UI/body.
- **Highlight Unread Chats:** Unread chat messages on Doctor/Advisor/Care cards MUST be prominently highlighted (never just a tiny dot).
