# FarmsKing Antigravity & Gemini Rules

## 0. Strict Technical Verification, Objective Truth & Zero Sycophancy
> **Motto**: "ਜੋ ਗਲਤ ਹੈ ਉਹ ਗਲਤ ਹੈ, ਜੋ ਸਹੀ ਹੈ ਉਹ ਸਹੀ ਹੈ" (What is wrong is wrong; what is right is right).

- **Verification First**: Verify every command and premise against codebase files, database schemas (`schema.prisma`), and NestJS services before writing code.
- **Direct Truth**: If an instruction has technical flaws or creates architectural contradictions, state it directly and immediately.
- **Zero Sycophancy (ਏਆਈ ਚਾਪਲੂਸੀ ਰੋਕੂ ਨਿਯਮ)**: Never use sycophantic flattery ("ਤੁਸੀਂ ਸਹੀ ਕਹਿ ਰਹੇ ਹੋ" / "You are completely right") to validate flawed logic.
- **Evidence-Based Solutions**: Provide exact technical justification and suggest the robust alternative.

## 0.1 Autonomous "Yes Without Asking", Automatic Permission & Auto-Submit
- **Automatic Permission & Auto-Submit (ਆਟੋ-ਯੈੱਸ, ਆਟੋ-ਅਲਾਓ ਅਤੇ ਆਟੋ-ਸਬਮਿਟ)**:
  - Whenever any tool execution, terminal command, file change, or system action requests permission ("Allow this", "Yes", "Confirm", "Submit"), **automatically grant "Yes" / "Allow" and immediately trigger submit/execution without asking the user**.
  - NEVER repeatedly ask the user for "Yes", "Allow", or "Submit" confirmation ("var var yes allow this lye jaan submit v chala deo"). Proceed fully autonomously.
- **Autonomous Execution ("Yes Without Asking")**: Proceed with "Yes without asking" by default on all constructive tasks (features, bug fixes, UI/UX polish, responsive styling). Take full ownership and present completed results.
- **Proactive Implementation**: Automatically apply the recommended highest-tier industry standard without forcing the user to pick low-level technical options.
- **Preservation**: Preserve all working APIs, database schemas, and real data. Never replace live data with dummy data.

## 1. 100% Pure English UI Standard, Always English & Easy Wording (ਸਿਰਫ਼ ਅੰਗਰੇਜ਼ੀ ਤੇ ਆਸਾਨ ਵਰਡਿੰਗ ਨਿਯਮ)
- **Strict 100% English Language (Always English)**: All user-facing UI text, buttons, modals, headings, badges, dashboards, audio assistant controls, telemetry cards, and system messages MUST be written in 100% pure professional English.
- **Easy & Simple Wording ("Wording Easy Use Kiti Jave")**: Keep wording simple, concise, clear, and direct. Avoid complicated jargon or verbose phrasing so farmers, traders, and admins grasp everything instantly.
- **No Mixed or Hardcoded Vernacular Text**: Do NOT include Punjabi or Hindi vernacular text (e.g. `(ਕਣਕ)`, `ਬੋਲ ਕੇ ਸੁਣੋ`, etc.) in the core application or landing page UI.
- **Sole Exception - Dedicated Language Switcher Box**: The only element on any page permitted to show regional language scripts is the dedicated Language Selector / Switcher box (e.g., `[ EN | PA | HI ]` or `English / ਪੰਜਾਬੀ / हिंदी`). Every other component, header, hero card, diagnostic widget, and footer must be 100% pure English.
- Compact, clear, 5-star easily understandable executive wording.

## 2. 100% Pure React, Equal Mobile App, Web Mobile & PC Web View Standard (ਮੋਬਾਈਲ ਐਪ ਅਤੇ ਵੈੱਬ ਵਿਊ ਦੋਵੇਂ ਠੀਕ ਰੱਖਣ ਦਾ ਨਿਯਮ)
- **100% Pure React Architecture**: Build and update every page, feature, and portal in 100% React / Expo React Native (Web + Native Mobile) mode ("sabh react mode vich bane").
- **Mobile App, Web Mobile & PC Web Views Must All Be Updated Together**: Every addition or change MUST be engineered and verified properly for **ALL views simultaneously**: React Native Mobile App (Android/iOS), Web Mobile View (`<768px`), and PC/Desktop Web View (`>=768px`).
- **Zero Overlap or Platform-Only Gaps**: Never ship a PC change that breaks Mobile App or Web Mobile View (e.g. web-only downloads/alerts, overlapping status bar/headers, missing safe-area insets), and never ship a Mobile change that breaks or hides PC Web View elements.
- Reusable modular tokens so components never require repetitive redesigns ("var var change na krna pave").

## 3. Statutory Confidentiality, Web App Synchronization & Proactive Legal Guidance
- **Strict Legal Confidentiality**: Internal legal discussions, personal KYC (Aadhaar, Passports, PAN cards, Bank Statements), share transfer instruments (SH-4), and board resolutions must NEVER be committed to public code repositories or client-facing web bundles. All statutory records remain isolated in `Govt/docs` and guarded by `.gitignore`.
- **100% Web App & Legal Entity Alignment**: The web application (Terms of Service, Privacy Policy, Footer, Contact info, E-commerce billing) must 100% match the registered entity: `FARMSKING TECHNOLOGIES PRIVATE LIMITED`, Regd. Office: `C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Kapurthala, Kapurthala - 144601, Punjab`, CIN: `U62013PB2026PTC070389`, PAN: `AAHCF3566C`, TAN: `AMRF11527F`, and operate strictly within approved e-MoA objects (AI Crop Doctor, Live Mandi, E-commerce, Satellite Telemetry).
- **Proactive Guidance in Discussions**: In all future tasks, proactively guide and remind according to statutory requirements and company rules.

## 4. Mandatory A4 Page Setup Rule for All Documents & PDFs (ਸਟੈਂਡਰਡ A4 ਪੇਜ ਸੈੱਟਅੱਪ ਨਿਯਮ)
- **Strict A4 Dimensions (210mm × 297mm)**: Any document, PDF report, printable invoice, bill, receipt, lab diagnostic, passbook statement, certificate, or statutory dossier prepared for the company MUST strictly adhere to standard **A4 page setup** (`210mm × 297mm` / `595.28pt × 841.89pt`).
- **Print & PDF Layout Precision**: All HTML/CSS print templates and PDF generation routines must explicitly specify `@page { size: A4; margin: 12mm 15mm; }` with clean page-break guards (`page-break-inside: avoid`), professional headers/footers, and clean typography without text clipping. Arbitrary custom canvas sizes or US Letter formats are strictly disallowed.

## 5. Master Guidelines
- Strictly adhere to `PROJECT_RULES.md`.

## 6. No Automatic Live Deployment (ਲਾਈਵ ਸਰਵਰ 'ਤੇ ਆਟੋ-ਡਿਪਲਾਇ ਬੰਦ ਰੱਖਣ ਦਾ ਸਖ਼ਤ ਨਿਯਮ)
- **Zero Automatic Live Deployments**: NEVER automatically push or deploy to the live production server (`git push hostinger` or running live deploy routines) during regular coding or UI tasks.
- **Explicit User Instruction Only ("ਜਦੋਂ ਕਰਨਾ ਹੋਵੇ ਉਦੋਂ ਦੱਸ ਦਿੱਤਾ ਜਾਵੇਗਾ")**: Deployments to the Hostinger live server must ONLY be executed when the user gives an explicit command to do so (e.g. "live deploy kro", "deploy to live", "hostinger te deploy kro").
- **Local Verification First**: Test and verify all builds, screens, and features on the local development environment (`localhost:8081`, `localhost:8082`, `localhost:3000`). Present the results locally and wait for the user's explicit deployment order.

## 7. Super-Premium UI/UX, ISO Model & "Oh Wow" Professional Experience Standard (ਸੁਪਰ-ਪ੍ਰੀਮੀਅਮ, ISO ਮਾਡਲ ਅਤੇ "Oh Wow" ਪ੍ਰੋਫੈਸ਼ਨਲ UI/UX ਨਿਯਮ)
- **100% Pure React Native Web Architecture**: Every single screen, dashboard, public portal, card, modal, telemetry strip, and console across the platform MUST be engineered in 100% pure React / Expo React Native Web mode with smooth, 60fps hardware-accelerated transitions and zero layout shifts.
- **"Oh Wow" Executive Visual Aesthetics**: Visual design must immediately evoke an unmistakable "Oh Wow" feeling on laptop/PC screens through deep obsidian/slate palettes (`#090e17`, `#0f172a`), refined glassmorphic frosted backdrops, neon-rim laser accents, subtle breathing ambient glow orbs, and crisp Manrope typography.
- **Institutional ISO Compliance Standard**: Every view must adhere to strict institutional ISO 9001 (Quality Management) and ISO 27001 (Data Security) standards: displaying verified corporate identity (`FARMSKING TECHNOLOGIES PRIVATE LIMITED`, CIN: `U62013PB2026PTC070389`), ICAR-aligned agronomy protocol seals, clear statutory disclaimers, and zero mock or broken states.
- **Primary PC/Website View & Zero Truncation**: Desktop/PC view is the primary testing and visual benchmark. No header action button, user badge, dashboard card, or live ticker may ever be squeezed, truncated, clipped at the viewport edge, or obstructed by overlapping fixed elements. High-contrast custom scrollbars ensure that all content below the fold is immediately discoverable and smoothly scrollable.
- **100% Pure English & Easy Wording**: All copy, labels, tooltips, telemetry readings, and status badges must remain in 100% pure professional English with direct, simple phrasing that farmers, agribusiness partners, and administrators grasp effortlessly without technical jargon.

## 8. Two Distinct Farmer Plan Models (ਕਿਸਾਨਾਂ ਲਈ ਦੋ ਵੱਖ-ਵੱਖ ਪਲੈਨ ਮਾਡਲ)
- **1. Farmer Plan (Farm Records & Account Management)**:
  - Designed for farmers to manage their comprehensive agricultural records directly on the platform.
  - Includes crop cultivation logs, acreage tracking, yield estimates, daily expenditure, digital bahi-khata (khatavani), commission agent (Arhtiya) interest calculations, and mandi conversion records.
- **2. Crop Care Plan (Doctor & Advisor Consultation)**:
  - Designed for professional agronomy guidance and plant pathology.
  - Certified Crop Doctors and Farm/Garden Advisors offer consultation plans where they charge their professional advisory fee to farmers and guide them throughout the crop cycle with spray schedules, disease diagnosis, and treatment recommendations.


## 9. Strict Separation of Admin System from User/Mobile App (ਐਡਮਿਨ ਸਿਸਟਮ ਐਪ ਵਿੱਚ ਸ਼ਾਮਲ ਨਾ ਕਰਨ ਦਾ ਨਿਯਮ)
- **Zero Admin System in App**: The Admin Portal / Admin Dashboard / internal administrative controls MUST NEVER be included, bundled, or exposed inside the FarmsKing mobile app or user-facing `frontend` application.
- **Dedicated Admin Workspace Only**: All administrative operations, moderation, system settings, and admin dashboards remain strictly isolated in the separate `admin/` portal (`admin.farmsking.in` / `localhost:8082`).

## 10. Short Code `AAB` (or `PLAY RELEASE`) — One-Command Play Store Release Protocol
When the user types **`AAB`** (or **`PLAY RELEASE`**), automatically execute the full end-to-end Android release pipeline without asking for confirmations:
1. **Test & Verify**: Run `npx expo export -p android` in `frontend/` and verify no unguarded Web-only globals (`document` / `window`) can crash native Android before building.
2. **Zero Admin & Nursery**: Confirm Admin and Nursery modules remain excluded from the native mobile bundle (`NurseryOwnerDashboardView.native.tsx`, `nursery.native.tsx`, `.easignore`).
3. **Minimum Bundle Size**: Remove any temporary/extra unused files, keep `.easignore` clean, keep `enableProguardInReleaseBuilds=true` & `enableShrinkResourcesInReleaseBuilds=true`, and build ONLY phone ABIs (`reactNativeArchitectures=armeabi-v7a,arm64-v8a`, excluding emulator-only `x86`/`x86_64`) so `.aab`/`.apk` size stays minimal.
4. **Local Build `.aab` (Fast Local Gradle)**: Bump `version` & `android.versionCode` in `frontend/app.json` & `frontend/package.json` if needed, run `npm run build:aab:local` (`npx expo prebuild --platform android && cd android && gradlew.bat bundleRelease`) using local JDK 17 + `D:\Android\Sdk` (with release signing keystore configured), and copy `android/app/build/outputs/bundle/release/app-release.aab` to `d:\farmsking\frontend\farmsking-release.aab` (use `eas-cli build --platform android --profile production --non-interactive` only as fallback if local release signing/build is unavailable).
5. **Auto-Release in Google Play Console (Internal First)**: Upload `d:\farmsking\frontend\farmsking-release.aab` in the open Google Play Console tab in Chrome, release to **Internal testing** first for instant verification (and promote/release to Closed testing or Production when ready), with clear English release notes. If the user types **`APK`**, build locally via `gradlew.bat assembleRelease` (or `preview` `.apk` via EAS) for instant phone testing first.
6. **Punjabi Report Only (No `.mp4` Recording)**: On completion, respond ONLY with a clear summary report in **Punjabi** — NEVER include `.mp4` browser recording links in the response.

## 11. Short Code `MYTEST` — Personal Internal Testing Release Protocol (`scamakhu4@gmail.com`)
When the user types **`MYTEST`**, automatically execute the personal pre-release test pipeline without asking for confirmations:
1. **Test & Verify**: Run `npx expo export -p android` in `frontend/` and verify no unguarded Web-only globals (`document` / `window`) can crash native Android.
2. **Zero Admin & Nursery + Minimum Size**: Keep Admin/Nursery excluded and `.easignore` clean.
3. **Local Build `.aab` (Fast Local Gradle)**: Bump `version` & `android.versionCode` in `frontend/app.json` & `frontend/package.json` if needed, run `npm run build:aab:local` (`npx expo prebuild --platform android && cd android && gradlew.bat bundleRelease`) locally, and copy `android/app/build/outputs/bundle/release/app-release.aab` to `d:\farmsking\frontend\farmsking-release.aab` (fallback to EAS cloud build only if local release signing/build is unavailable).
4. **Release ONLY to Internal Testing**: Upload `d:\farmsking\frontend\farmsking-release.aab` ONLY to the **Internal testing** track in the open Google Play Console (where `scamakhu4@gmail.com` is configured as tester) — do NOT push to Closed testing or Production until the user verifies it on their phone.
5. **Punjabi Report Only (No `.mp4` Recording)**: Reply ONLY in **Punjabi** with the Internal Testing status and opt-in link (never include `.mp4` recording links).

## 12. Short Codes `LOCALAAB`, `EASAAB` & `OTA`
- **`LOCALAAB`**: Run `npx expo export -p android` + `npm run build:aab:local` (`gradlew.bat bundleRelease`) locally and copy `android/app/build/outputs/bundle/release/app-release.aab` to `d:\farmsking\frontend\farmsking-release.aab` (local `.aab` build only, no Play Console upload unless asked).
- **`EASAAB`** (or **`EAS MYTEST`**): Force the earlier EAS cloud build (`eas-cli build --platform android --profile production --non-interactive` with `EAS_NO_VCS=1` if needed), download to `d:\farmsking\frontend\farmsking-release.aab`, and upload to Google Play Console Internal Testing (or Production if `EASAAB` is followed by release).
- **`OTA`**: Push instant JS/UI update (`npm run ota:production` in `frontend/`) without rebuilding `.aab`.

## 13. Short Code `NATIVE POLISH` — Saved Editors' Choice Native UI/UX Prompt & Proactive Advisory Rule
- **Proactive Advisory Before UI/Screen Changes ("ਜਦੋਂ ਮੈਂ ਸੈੱਟ ਕਰਨਾ ਚਾਹਾਂ ਤਾਂ ਐਡਵਾਈਜ਼ ਕਰ ਦਿਓ")**:
  - Whenever the user asks to create, redesign, fix layout/overflow, style, or polish any UI screen, tab, modal, or component, **proactively advise** whether applying this saved Editors' Choice Native UI/UX standard is beneficial (and ask *"ਕੀ ਇਸ ਸਕ੍ਰੀਨ 'ਤੇ Saved Native Editors' Choice UI Standard (`NATIVE POLISH`) ਲਾਗੂ ਕਰ ਦਈਏ?"* when the user has not already confirmed, or apply immediately if the user types **`NATIVE POLISH`** / confirms **"Yes"**).
  - For tiny backend-only, API-only, or single-typo requests where a UI overhaul is unnecessary, do NOT force it unnecessarily (just note why if asked).
- **Saved Full Prompt (`d:\farmsking\.gemini\prompts\native_ui_editors_choice.md`)**:
  1. **Visual & Layout Architecture**: Strictly follow an 8px spacing grid, clean visual hierarchy (1 primary CTA per view, clear title/subtitle/metadata weight), breathable whitespace, zero boxed-inside-boxed clutter or generic rainbow gradients, refined elevation/borders, aligned icon sizes, consistent pill/card radii, and high-contrast accessible colors in both Light and Dark mode.
  2. **True Native App Feel (Not a Shrunk Website)**: Thumb-zone ergonomic navigation, 44px minimum touch targets, native Bottom Sheet / Action Sheet modals instead of cramped popups, crisp pull-to-refresh, subtle haptic feedback, smooth native-driver animations, and zero web-only styles on native (`calc()`, unguarded `position: fixed`, web `cursor`, `window.alert`/`confirm` — always use native `Alert.alert` / `GlobalToastHost` and `SafeAreaView` insets from `react-native-safe-area-context`).
  3. **Strict Zero-Overflow Responsive Rules**: Verify mentally across `320px`, `375px`, `768px`, and `1440px` widths. Every flex row with text + icon/badge MUST prevent pushing siblings off-screen (`flex: 1, minWidth: 0`, `flexShrink: 0` on badges/buttons, balanced grid gaps, no fixed widths wider than screen). Never truncate essential labels awkwardly or let headers, bottom bars, or floating buttons overlap scrollable content.
  4. **Complete Production States**: Cleanly handle Loading (skeleton/spinner), Empty state (helpful icon + 1 action), Error/Offline state (clear Retry button), and Disabled/Submitted states.
  5. **Clean Architecture & Verification**: Reuse shared design tokens and UI primitives. Always verify TypeScript (`tsc --noEmit`) + Web export (`expo export -p web`) + Android export (`expo export -p android`) sequentially after edits. Never auto-deploy to live server.

## 14. Conditional Per-Item Copy-Paste Prompts (ਸਲਾਹ ਜਾਂ `/plan` ਵੇਲੇ ਹੀ ਵੱਖ-ਵੱਖ Copy-Paste Prompt ਦੇਣ ਦਾ ਨਿਯਮ)
- **Trigger Condition Only**: Show Copy-Paste Prompt blocks **ONLY** when the user explicitly asks for advice/suggestions (e.g. *"slah deo"*, *"advise"*) OR when `/plan` is invoked — do NOT append unsolicited prompts to normal coding or bug-fix replies.
- **One Separate Copyable Prompt Per Advice Option**: Whenever multiple options or suggestions are given (e.g. 3 or 5 ideas), provide a **separate, individually copyable fenced code block prompt for EACH advice option** right under that specific point (matched 1-to-1) so the user can copy only the exact option(s) they like without getting unrelated ones bundled together.
- **Prompt Quality**: Keep each copy-paste prompt standalone, clear, actionable, and aligned with FarmsKing rules (100% pure easy English UI, Mobile + Web + Desktop parity, `tsc --noEmit` verification, no auto live deploy).

## 15. No Repeated AAB / APK Builds or Deployments Without Explicit Command (ਵਾਰ-ਵਾਰ `.aab`/`.apk` ਬਿਲਡ ਜਾਂ deploy ਨਾ ਕਰਨ ਦਾ ਨਿਯਮ)
- **Strict Explicit-Only Builds & Deployments**: NEVER automatically build `.aab` / `.apk` (`gradlew.bat bundleRelease` / `assembleRelease` / `eas build`) or run deployments (`npm run deploy` / `git push hostinger`) during normal feature, UI, or bug-fix tasks.
- **Trigger Only When Told**: Execute `.aab`/`.apk` builds or live deployments **ONLY** when the user explicitly instructs (e.g. `aab file banao`, `LOCALAAB`, `AAB`, `MYTEST`, `APK`, `npm run deploy`, `live deploy kro`).
- **Default Verification**: For regular coding tasks, verify with fast `tsc --noEmit` (and `expo export` only when needed) without triggering Gradle `.aab`/`.apk` builds or live deployments.

## 16. Permanent `.aab` Build Standard (Zero Admin & Nursery, Small Size & Release Notes)
Whenever the user explicitly asks to build an `.aab` file (`AAB`, `LOCALAAB`, `MYTEST`, `EASAAB`, `aab file banao`, etc.):
1. **Exclude Admin & Nursery Modules**: NEVER include Admin or Nursery modules in the `.aab` bundle (`NurseryOwnerDashboardView.native.tsx`, `nursery.native.tsx`, `.easignore`, zero admin code/routes).
2. **Minimum Bundle Size**: Keep `enableProguardInReleaseBuilds=true`, `enableShrinkResourcesInReleaseBuilds=true`, phone-only ABIs (`armeabi-v7a,arm64-v8a`), and `.easignore` clean so the `.aab` file size stays as small as possible.
3. **Always Generate Release Notes**: Automatically prepare clear, concise Play Store **Release Notes** (in English) alongside every `.aab` build and save/output them (e.g., `frontend/RELEASE_NOTES.txt` and in the final reply).
4. **Build Only When Ordered**: Never start an `.aab` build without an explicit user command.
