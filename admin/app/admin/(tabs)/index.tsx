import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, SafeAreaView, StatusBar, Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { RoleThemes, UserRole } from '@/constants/Colors';
import { useRole } from '@/src/store/role-context';
import { useAuth } from '@/src/store/auth-context';
import { useMyWallet } from '@/src/hooks/useWallet';
import * as AppStorage from '@/src/lib/storage';

import { FarmerDashboardView } from '@/components/dashboards/FarmerDashboardView';
import { AdvisorDashboardView } from '@/components/dashboards/AdvisorDashboardView';
import { GardenAdvisorDashboardView } from '@/components/dashboards/GardenAdvisorDashboardView';
import { GardenerDashboardView } from '@/components/dashboards/GardenerDashboardView';
import { PartnerDashboardView } from '@/components/dashboards/PartnerDashboardView';
import { AdminDashboardView } from '@/components/dashboards/AdminDashboardView';
import { SuperAdminDashboardView } from '@/components/dashboards/SuperAdminDashboardView';
import { OperatorDashboardView } from '@/components/dashboards/OperatorDashboardView';
import { TechnicalTrainerDashboardView } from '@/components/dashboards/TechnicalTrainerDashboardView';
import { LabourDashboardView } from '@/components/dashboards/LabourDashboardView';
import { AdminExecutiveOverview } from '@/components/dashboards/AdminExecutiveOverview';
import { AdminChatModal } from '@/src/components/AdminChatModal';
import { WelcomeBonusModal } from '@/src/components/WelcomeBonusModal';
import { useExecutiveTheme } from '@/src/store/theme-context';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const Hoverable4DCard = ({ children, style, onPress }: any) => {
  return (
    <Pressable onPress={onPress} style={({ hovered, pressed }: any) => [
      style,
      hovered && {
        borderColor: 'rgba(0,255,135,0.55)',
        shadowColor: '#00ff87',
        shadowOpacity: 0.3,
        shadowRadius: 15,
        elevation: 10,
        transform: [{ scale: 1.02 }]
      },
      pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }
    ]}>
      {children}
    </Pressable>
  );
};

export default function HomeScreen() {
  const { role: currentRole } = useRole();
  const { user } = useAuth();
  const { colors } = useExecutiveTheme();
  const { data: wallet } = useMyWallet();
  const [showAdminChatModal, setShowAdminChatModal] = useState(false);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const theme = RoleThemes[currentRole] || RoleThemes.FARM_ADVISOR || RoleThemes.FARMER;

  useEffect(() => {
    if (!user?.id) return;

    const checkFirstTimeWelcome = async () => {
      // ONLY show welcome bonus popup if user registered via a referral link/code
      if (!user?.referredById) return;

      // 1. Check if user already claimed welcome bonus
      const hasClaimed = (wallet?.transactions ?? []).some(
        (t) => t.type === 'CREDIT' && t.reason?.toLowerCase().includes('welcome')
      );
      if (hasClaimed) return;

      // 2. Check if pop-up was already shown/dismissed once for this user
      const storageKey = `farmsking_welcome_popup_shown_${user.id}`;
      const alreadyShown = await AppStorage.getItemAsync(storageKey);

      if (!alreadyShown) {
        setShowWelcomeModal(true);
      }
    };

    checkFirstTimeWelcome();
  }, [user?.id, user?.referredById, wallet]);

  const handleCloseWelcomeModal = async () => {
    setShowWelcomeModal(false);
    if (user?.id) {
      await AppStorage.setItemAsync(`farmsking_welcome_popup_shown_${user.id}`, 'true');
    }
  };

  if (currentRole === 'CUSTOMER') {
    return <Redirect href={'/admin/(tabs)/admin_shop' as any} />;
  }

  const renderDashboardView = () => {
    switch (currentRole) {
      case 'FARMER':
        return <FarmerDashboardView onOpenAdminChat={() => setShowAdminChatModal(true)} />;
      case 'ADVISOR':
      case 'FARM_ADVISOR':
      case ('DOCTOR' as UserRole):
        return <AdvisorDashboardView />;
      case 'GARDEN_ADVISOR':
        return <GardenAdvisorDashboardView />;
      case 'GARDENER':
        return <GardenerDashboardView />;
      case 'AGENT':
        return <PartnerDashboardView />;
      case 'ADMIN':
      case 'SUPER_ADMIN':
      case 'MANAGER':
        return <AdminExecutiveOverview />;
      case 'OPERATOR':
        return <OperatorDashboardView />;
      case 'TECHNICAL_TRAINER':
        return <TechnicalTrainerDashboardView />;
      case 'LABOUR':
        return <LabourDashboardView />;
      default:
        return <FarmerDashboardView onOpenAdminChat={() => setShowAdminChatModal(true)} />;
    }
  };

  // On web, SafeAreaView doesn't reliably fill 100% viewport height.
  // Platform.select ensures native gets proper safe-area insets, web gets a plain View.
  const RootContainer: React.ElementType = Platform.OS === 'web' ? View : SafeAreaView;

  return (
    <RootContainer style={[styles.safeArea, { backgroundColor: colors.bg }]}>
      <StatusBar
        barStyle={colors.statusBarStyle === 'light' ? 'light-content' : 'dark-content'}
        backgroundColor={colors.headerBg}
      />
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {renderDashboardView()}

        {/* 🎁 First-Time Welcome Bonus Pop-Up Modal */}
        <WelcomeBonusModal
          visible={showWelcomeModal}
          onClose={handleCloseWelcomeModal}
        />

        {/* Admin Chat Modal for Farmers */}
        {currentRole === 'FARMER' ? (
          <AdminChatModal
            visible={showAdminChatModal}
            onClose={() => setShowAdminChatModal(false)}
          />
        ) : null}
      </View>
    </RootContainer>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    // Web: fill 100% of the parent height that _layout provides and clip overflow
    ...(Platform.OS === 'web' ? { height: '100%' as any, overflow: 'hidden' as any } : {}),
  },
  container: {
    flex: 1,
    width: '100%',
    overflow: 'hidden' as any,
  },
});
