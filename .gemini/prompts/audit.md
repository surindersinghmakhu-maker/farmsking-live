# FarmsKing Master Project Audit (`audit`)

Triggered whenever the user types **`audit`** (or asks for a full project audit). Execute every section systematically using targeted searches (`Select-String` / `rg`) and typechecks.

## 1. Build, Type Safety & Bugs
- Run `npx tsc --noEmit` in `backend/`, `frontend/`, and `admin/`.
- Check for unhandled promise rejections, missing `try/catch` in async routes/controllers, and broken API contracts between `frontend` / `admin` and `backend`.
- Fix safe, non-breaking bugs immediately; report any breaking/architectural bugs before changing schemas or APIs.

## 2. Duplicate, Extra & Temporary Code/Files
- Scan for temporary/scratch files (`*.tmp`, `*.bak`, `*.old`, `copy*`, stray `test_*.js` in root or `src/`), unused components, and duplicated helper functions.
- Consolidate duplicate logic into a single shared helper (e.g., `shared/` or `frontend/utils/` or `backend/src/common/`).
- Never delete files with uncertain usage without verifying zero references first.

## 3. Speed & Performance
- **Backend:** Check Prisma queries for N+1 loops, missing `select`/`take` pagination, missing DB indexes on hot filters, and heavy synchronous operations.
- **Frontend/Admin:** Check for unmemoized large lists (`FlatList` `keyExtractor`, `removeClippedSubviews`), heavy re-renders, unoptimized images, and blocking startup calls.

## 4. Privacy Leaks & Data Protection
- Verify no sensitive fields (`password`, `passwordHash`, `otp`, `otpHash`, `token`, `aadhaar`, `pan`, `bankAccount`) are returned in API responses or logged via `console.log`.
- Verify `.env`, `Govt/docs`, and private keys are gitignored and never bundled into `frontend` or `admin`.
- Check that user-scoped endpoints enforce `req.user.id` ownership (no IDOR).

## 5. Login System & Anti-Bypass Security
- Audit `backend/src/auth/` (login, OTP, JWT strategy, guards, refresh tokens, password/OTP verification).
- Ensure:
  - No hardcoded bypass OTPs, backdoor accounts, or `if (dev)` auth skips active in production.
  - Strict rate limiting / throttling on login, OTP send, and OTP verify endpoints.
  - Role-based access control (`@Roles(...)` + `RolesGuard`) on all Admin, Advisor, Seller, and Farmer-only routes.
  - Proper JWT expiration, secret validation (no weak fallback secret), and account status checks (`isActive`, `isBanned`).

## 6. Legal & FarmsKing Protection (Terms, Privacy, Disclaimers)
- Audit `frontend/app/terms.tsx`, `frontend/app/privacy-policy.tsx`, `frontend/app/refund-policy.tsx`, and any checkout/advisory disclaimers.
- Verify alignment with **FARMSKING TECHNOLOGIES PRIVATE LIMITED** (CIN: `U62013PB2026PTC070389`, Regd. Office: Kapurthala, Punjab), **DPDP Act 2023 (India)**, and **IT Act 2000**:
  - AI Crop Doctor & Advisory: clearly framed as decision-support/advisory, not guaranteed yield/crop outcome; limitation of liability.
  - Live Mandi & Market Prices: informational/indicative only, subject to APMC/mandi variations.
  - E-commerce & Marketplace: intermediary/marketplace terms, seller responsibility, return/refund windows.
  - Governing law & exclusive jurisdiction: Kapurthala / Punjab courts & arbitration clause.
  - Indemnity & liability cap protecting FarmsKing.

## 7. User Comfort, Profitability & Compact Short-Wording UI
- Check key user flows (Farmer, Gardener, Advisor, Seller, Customer) for:
  - Clear, short, 100% pure easy English copy (no verbose paragraphs, no hardcoded vernacular in core UI).
  - Actionable, profit-oriented UX (clear ROI/savings, mandi price trends, expense tracking clarity, zero-friction CTAs).
  - Complete loading, empty, and error states with retry buttons so users never see blank screens or raw technical errors.

## 8. `.aab` & Deploy Size Optimization
- Check `frontend/android/app/build.gradle` (`enableProguardInReleaseBuilds=true`, `enableShrinkResourcesInReleaseBuilds=true`, ABI splits `armeabi-v7a,arm64-v8a`).
- Check `.easignore` and `.gitignore` to ensure `admin/`, `backend/`, `Govt/`, `backups/`, `videos/`, and `NurseryOwnerDashboardView.native.tsx` / `nursery.native.tsx` are excluded from `.aab`.
- Scan `frontend/assets/` for oversized images/videos/fonts and `package.json` for unused heavy dependencies.

## 9. User Error & Problem Triage
- Check error boundaries, Sentry/logger hooks, and API error interceptors (`frontend/services/api.ts`) to ensure users get friendly, actionable messages instead of crashes or `500` raw dumps.

## Output Format for `audit`
1. **Auto-Fixed (Safe, Non-Breaking):** List exact files & changes applied immediately.
2. **Remaining Issues & Improvements:** Group by severity (Critical Security/Legal -> Bugs/Errors -> Performance/Size -> UX/Compactness), explaining:
   - What the problem is
   - How to fix it
   - How to improve it further
3. **Separate Copy-Paste Prompts:** Provide one fenced copy-paste prompt per remaining item so the user can execute each fix independently.
