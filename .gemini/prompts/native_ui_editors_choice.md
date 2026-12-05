# Saved Prompt: Editors' Choice Native UI/UX Polish (`NATIVE POLISH`)

Redesign and polish this screen/app to Apple App Store / Google Play Editors' Choice native quality. Treat Mobile App (360px-430px), Web Mobile, and Desktop Web (1280px+) as first-class experiences:

1. Visual & Layout Architecture:
   - Strictly follow an 8px spacing grid, clean visual hierarchy (1 primary CTA per view, clear title/subtitle/metadata weight), and breathable whitespace. Avoid boxed-inside-boxed clutter or generic rainbow gradients.
   - Use refined elevation/borders, aligned icon sizes, consistent pill/card radii, and high-contrast accessible colors in both Light and Dark mode.

2. True Native App Feel (Not a Shrunk Website):
   - Use thumb-zone ergonomic navigation, 44px minimum touch targets, native Bottom Sheet / Action Sheet modals instead of cramped popups, crisp pull-to-refresh, subtle haptic feedback, and smooth native-driver animations.
   - Zero web-only styles on native (`calc()`, unguarded `position: fixed`, web `cursor`, `window.alert`/`confirm` — always use native `Alert.alert` and `SafeAreaView` insets from `react-native-safe-area-context`).

3. Strict Zero-Overflow Responsive Rules:
   - Test mentally at 320px, 375px, 768px, and 1440px widths.
   - Every flex row with text + icon/badge MUST prevent pushing siblings off-screen (`flex: 1, minWidth: 0`, `flexShrink: 0` on badges/buttons, balanced grid gaps, no fixed widths wider than screen).
   - Never truncate essential labels awkwardly or let headers, bottom bars, or floating buttons overlap scrollable content.

4. Complete Production States:
   - Every view must cleanly handle Loading (skeleton/spinner), Empty state (helpful icon + 1 action), Error/Offline state (clear Retry button), and Disabled/Submitted states.

5. Clean Architecture & Verification:
   - Reuse shared design tokens and UI primitives. Verify TypeScript + Web export + Android export after edits. Do not deploy to live server.
