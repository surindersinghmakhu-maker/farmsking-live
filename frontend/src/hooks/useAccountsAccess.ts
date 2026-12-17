import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import * as Storage from '@/src/lib/storage';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { useMyCrops } from '@/src/hooks/useCrops';
import { showAlert } from '@/src/utils/crossPlatformAlert';

const STORAGE_KEY_PREFIX = 'farmsking_accounts_unlocked_';

/**
 * Locks the Accounts main tab for new Farmer accounts until they add at least one crop.
 * Once a crop is added, the unlock flag is persisted per user so Accounts stays enabled permanently.
 */
export function useAccountsAccess() {
  const { user } = useAuth();
  const { role } = useRole();
  const isFarmerRole = role === 'FARMER';
  const { data: myCrops, isLoading: isCropsLoading } = useMyCrops();
  const [persistedUnlocked, setPersistedUnlocked] = useState<boolean | null>(null);

  const storageKey = user?.id ? `${STORAGE_KEY_PREFIX}${user.id}` : null;

  useEffect(() => {
    let active = true;
    if (!storageKey || !isFarmerRole) {
      setPersistedUnlocked(true);
      return;
    }
    Storage.getItemAsync(storageKey)
      .then((val) => {
        if (active) setPersistedUnlocked(val === '1');
      })
      .catch(() => {
        if (active) setPersistedUnlocked(false);
      });
    return () => {
      active = false;
    };
  }, [storageKey, isFarmerRole]);

  useEffect(() => {
    if (!isFarmerRole || !storageKey) return;
    if (Array.isArray(myCrops) && myCrops.length > 0 && persistedUnlocked !== true) {
      setPersistedUnlocked(true);
      void Storage.setItemAsync(storageKey, '1').catch(() => {});
    }
  }, [isFarmerRole, storageKey, myCrops, persistedUnlocked]);

  const hasAnyCrop = Array.isArray(myCrops) && myCrops.length > 0;
  const isUnlocked = !isFarmerRole || persistedUnlocked === true || hasAnyCrop;
  const isAccountsLocked =
    isFarmerRole && persistedUnlocked === false && !isCropsLoading && !hasAnyCrop;

  const promptAddCropForAccounts = () => {
    showAlert(
      'Add Crop Required',
      'Please add at least one crop first to work in Accounts.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add Crop',
          onPress: () => {
            router.push('/(user)/(tabs)/farm' as any);
          },
        },
      ],
    );
  };

  return {
    isAccountsLocked,
    isUnlocked,
    promptAddCropForAccounts,
  };
}
