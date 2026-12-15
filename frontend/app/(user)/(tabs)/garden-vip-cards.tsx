import { Redirect } from 'expo-router';

/**
 * Legacy route kept as a clean redirect to the unified Garden Consultant screen.
 */
export default function GardenVipCardsScreen() {
  return <Redirect href="/garden/advisors" />;
}
