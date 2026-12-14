import { Stack } from 'expo-router';

/**
 * Stack layout for the Planting (garden) tab — mirrors farm/_layout.tsx
 * so Expo Router reliably maps <Tabs.Screen name="garden" /> on Android, iOS, and Web.
 */
export default function GardenStackLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]" />
      <Stack.Screen name="expenses" />
      <Stack.Screen name="advisors" />
      <Stack.Screen name="report-issue" />
    </Stack>
  );
}
