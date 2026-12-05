import { Redirect, Stack } from 'expo-router';
import { useAuth, hasActiveAdminStaffRole } from '@/src/store/auth-context';

export default function AdminLayout() {
  const { user, isLoading } = useAuth();
  
  if (isLoading) return null;
  if (!user || !hasActiveAdminStaffRole(user)) {
    return <Redirect href={'/(auth)/login' as any} />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
