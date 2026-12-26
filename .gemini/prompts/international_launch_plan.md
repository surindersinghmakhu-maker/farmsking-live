# FarmsKing International Launch Plan & Saved Settings

Saved aside per developer instruction so the current India-focused production app stays clean while all international launch requirements are ready to apply on command.

## 1. Login Country Code Picker (Saved Code Reference)
- **File:** `frontend/app/(auth)/login.tsx` & `frontend/src/hooks/useFirebasePhoneAuth.ts`
- **Countries:** India (`+91` default), USA/Canada (`+1`), UK (`+44`), Australia (`+61`), UAE (`+971`), Saudi Arabia (`+966`), Germany (`+49`), France (`+33`), Italy (`+39`), Spain (`+34`), Singapore (`+65`), Malaysia (`+60`), New Zealand (`+64`), Nepal (`+977`), Bangladesh (`+880`), Sri Lanka (`+94`), Kenya (`+254`), Nigeria (`+234`).
- **Behavior:**
  - Keep `+91` (10 digits) as default for India.
  - For non-India country codes, allow 7–15 digits (`maxLength={15}`) and pass E.164 (`${countryCode}${digits}`) to Firebase Phone Auth and backend OTP endpoints.

## 2. Backend E.164 Phone & OTP Support
- **Files:** `backend/src/modules/auth/auth.service.ts`, `frontend/app/(auth)/forgot-password.tsx`
- **Change:** Store and match full E.164 phone numbers (`+countryCode + digits`) instead of `rawDigits.slice(-10)` when country is non-India. Configure international SMS/WhatsApp OTP routing.

## 3. Address / Postal Code (Non-India)
- **Files:** `frontend/app/(auth)/login.tsx` (New User modal), `frontend/app/profile.tsx`
- **Change:** Make 6-digit India Post `lookupPincode` optional outside India and allow Country, City/State, and Postal/ZIP Code entry.

## 4. Currency & Payments
- **Reference:** `frontend/src/constants/translations.ts` (`LANGUAGE_OPTIONS` already holds `currencySymbol`, `currencyCode`, `defaultUnit`).
- **Change:** Create a shared `formatCurrency(amount)` helper using active country/currency metadata and activate **Razorpay International** (USD, EUR, GBP, AED, CAD, AUD) on `farmkingindia@gmail.com` (`FARMSKING TECHNOLOGIES PRIVATE LIMITED`, CIN `U62013PB2026PTC070389`). Google Play Billing handles 170+ countries automatically for in-app purchases.

## 5. Land Units & Mandi
- **Change:** Default to `Hectare` for international users (keeping `Acre / Killa / Kanal / Marla / Bigha` for India) and hide India-only APMC Mandi cards outside India.
