import React, { useCallback, useMemo, useRef, useState } from 'react';
import { auth } from '@/src/lib/firebase';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  Modal,
  Alert,
  ActivityIndicator,
  Switch,
  Linking,
 RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import * as Haptics from '@/src/utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import * as AuthSession from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useAuth } from '@/src/store/auth-context';
import { useRole } from '@/src/store/role-context';
import { useUpdateMyAddress } from '@/src/hooks/useAdvisorProfile';
import { useMyAddresses, useCreateAddress, useUpdateAddress, useDeleteAddress, useSetDefaultAddress } from '@/src/hooks/useAddresses';
import { verifyAccountPassword, sendEmailVerificationApi, sendEmailUpdateOtpApi, verifyEmailUpdateOtpApi, sendUpiUpdateOtpApi, verifyUpiUpdateOtpApi, changePasswordApi, forgotPasswordStart } from '@/src/api/auth.api';
import { useFirebasePhoneAuth, formatFirebasePhoneAuthError } from '@/src/hooks/useFirebasePhoneAuth';
import type { CustomerAddress } from '@/src/api/addresses.api';
import { lookupPincode, PincodeOffice } from '@/src/api/pincode.api';
import { uploadPhoto } from '@/src/api/uploads.api';
import { RoleThemes } from '@/constants/Colors';
import { FONT, RADIUS, SPACING, premiumShadow } from '@/constants/theme';
import { Avatar } from '@/src/components/Avatar';
import { LabourFamilySwitcher } from '@/src/components/LabourFamilySwitcher';
import { useLabourDashboard } from '@/src/hooks/useLabour';
import { usePullToRefresh } from '@/src/hooks/usePullToRefresh';
import { showAppToast } from '@/src/components/GlobalToastHost';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
  '742233980320-ito7h8q3iq5vdon6b93qc08q5l8c3v9v.apps.googleusercontent.com';
const GOOGLE_ANDROID_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
  '742233980320-ss8c62oo6oevn0145hla46n68rjih81e.apps.googleusercontent.com';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const getCleanMobile = (mobile?: string | null) => {
  if (!mobile || mobile.startsWith('G_')) return '';
  return mobile;
};

export default function ProfileScreen() {
  const { refreshing, onRefresh } = usePullToRefresh();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; openPassword?: string }>();
  const { user, updateUser, refreshUser, linkGoogle, unlinkGoogle, sendMobileLinkOtp, verifyMobileLinkOtp } = useAuth();
  const { role } = useRole();
  const updateAddress = useUpdateMyAddress();
  const isCustomerRole =
    role === 'CUSTOMER' ||
    user?.role === 'CUSTOMER' ||
    (!user?.roles || user.roles.length === 0 || user.roles.every((r: any) => r === 'CUSTOMER'));
  const theme = RoleThemes[user?.role === 'ADVISOR' ? 'FARM_ADVISOR' : 'FARMER'] ?? RoleThemes.FARMER;

  const [googleLoading, setGoogleLoading] = useState(false);
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [confirmationResult, setConfirmationResult] = useState<any>(null);

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordChangeMode, setPasswordChangeMode] = useState<'PASSWORD' | 'OTP'>('PASSWORD');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordOtpCode, setPasswordOtpCode] = useState('');
  const [isSendingPassOtp, setIsSendingPassOtp] = useState(false);
  const [passOtpSent, setPassOtpSent] = useState(false);
  const [passDevOtp, setPassDevOtp] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const handleSendPasswordResetOtp = async () => {
    const num = userMobile.replace(/\D/g, '').slice(-10);
    if (num.length !== 10) {
      setPasswordError('Please enter a valid 10-digit registered mobile number.');
      return;
    }
    setIsSendingPassOtp(true);
    setPasswordError(null);
    setPassDevOtp(null);
    try {
      const res = await forgotPasswordStart({ mobile: num });
      setPassOtpSent(true);
      if (res.devOtp) setPassDevOtp(res.devOtp);
      Alert.alert('📱 OTP Sent', 'A verification OTP has been sent to your registered mobile number via SMS.');
    } catch (err: any) {
      setPasswordError(err?.response?.data?.message || err?.message || 'Could not send verification OTP.');
    } finally {
      setIsSendingPassOtp(false);
    }
  };

  const handleChangePassword = async () => {
    const newPass = newPassword.trim();
    if (newPass.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPass !== confirmNewPassword.trim()) {
      setPasswordError('New passwords do not match.');
      return;
    }

    if (passwordChangeMode === 'PASSWORD' && !oldPassword.trim()) {
      setPasswordError('Please enter your current password, or switch to "Verify via OTP" below.');
      return;
    }
    if (passwordChangeMode === 'OTP' && (!passwordOtpCode.trim() || passwordOtpCode.trim().length < 4)) {
      setPasswordError('Please enter the 4 to 6-digit OTP code sent to your mobile.');
      return;
    }

    setIsChangingPassword(true);
    setPasswordError(null);
    try {
      if (passwordChangeMode === 'OTP') {
        await changePasswordApi({ resetOtp: passwordOtpCode.trim(), newPassword: newPass });
      } else {
        await changePasswordApi({ oldPassword: oldPassword.trim(), newPassword: newPass });
      }

      setIsPasswordModalOpen(false);
      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordOtpCode('');
      setPassOtpSent(false);
      Alert.alert('✅ Success', 'Password updated successfully! You can now log in using your new password.');
    } catch (err: any) {
      setPasswordError(err?.response?.data?.message || err?.message || 'Failed to update password.');
    } finally {
      setIsChangingPassword(false);
    }
  };


  const [profileDevOtp, setProfileDevOtp] = useState<string | null>(null);

  const handleSendOtp = async () => {
    const num = userMobile.replace(/\D/g, '').slice(-10);
    if (num.length !== 10) {
      Alert.alert('Invalid Mobile', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (num === getCleanMobile(user?.mobile)) {
      Alert.alert('Notice', 'This is already your current registered mobile number.');
      setIsEditingMobile(false);
      return;
    }
    setIsSendingOtp(true);
    setOtpError(null);
    setProfileDevOtp(null);
    try {
      const res = await sendMobileLinkOtp(num);
      const isLocalhostEnv =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1' ||
          window.location.hostname.includes('192.168.'));
      if (res?.devOtp && isLocalhostEnv) {
        setProfileDevOtp(res.devOtp);
        setOtpCode(String(res.devOtp));
      } else {
        setOtpCode('');
      }
      setIsOtpModalOpen(true);
      Alert.alert('📲 OTP Sent', res.message || 'Verification OTP code has been sent to your new mobile number!');
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || err?.message || 'Could not send verification OTP.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleSendEmailVerification = async (targetEmail?: string) => {
    const toSend = (targetEmail || email).trim().toLowerCase();
    if (!toSend || !toSend.includes('@') || !toSend.includes('.')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    setIsSendingEmailVerification(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      const res = await sendEmailVerificationApi(toSend, origin);
      if (res.success) {
        setIsEditingEmail(false);
        Alert.alert(
          '✉️ Verification Link Sent',
          `We sent an email verification link to:\n${toSend}\n\nPlease click the link in your inbox to verify and activate this email.`,
        );
        await refreshUser();
      } else {
        Alert.alert('Verification Failed', res.message || 'Could not send verification email.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || err?.message || 'Failed to send verification email.');
    } finally {
      setIsSendingEmailVerification(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setOtpError('Please enter 6-digit OTP code.');
      return;
    }
    setIsVerifyingOtp(true);
    setOtpError(null);
    try {
      const res = await verifyMobileLinkOtp({
        mobile: userMobile,
        otp: otpCode.trim(),
      });
      setIsOtpModalOpen(false);
      setIsEditingMobile(false);
      setOtpCode('');
      setProfileDevOtp(null);
      await refreshUser();
      Alert.alert(
        '✅ Mobile Verified & Updated',
        res.message || 'Your new mobile number has been verified and updated successfully!'
      );
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || err?.message || 'Failed to verify OTP.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleInitiateEmailUpdate = async (targetEmail?: string) => {
    setEmailError(null);
    setEmailOtpError(null);
    const cleanEmail = (targetEmail ?? email).trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Please enter a valid email address.';
      setEmailError(msg);
      if (Platform.OS !== 'web') Alert.alert('Invalid Email', msg);
      return;
    }
    const alreadyVerified = Boolean(user?.isEmailVerified || (user?.googleId && user?.email));
    if (alreadyVerified && cleanEmail === (user?.email || '').trim().toLowerCase()) {
      const msg = 'This is already your current verified email address.';
      setEmailError(msg);
      if (Platform.OS !== 'web') Alert.alert('Notice', msg);
      setIsEditingEmail(false);
      return;
    }

    const cleanRegisteredMobile = getCleanMobile(user?.mobile).replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanRegisteredMobile)) {
      const msg = 'No registered 10-digit mobile number found. Please link and verify your mobile number above first.';
      setEmailError(msg);
      if (Platform.OS !== 'web') Alert.alert('Mobile Required', msg);
      return;
    }

    setEmail(cleanEmail);
    setIsSendingEmailOtp(true);
    setEmailDevOtp(null);
    try {
      const sendRes = await emailPhoneAuth.sendOtp(cleanRegisteredMobile);
      if (!sendRes?.success) {
        const msg = formatFirebasePhoneAuthError(sendRes?.error);
        setEmailError(msg);
        setEmailOtpError(msg);
        if (Platform.OS !== 'web') Alert.alert('Error', msg);
        return;
      }

      setEmailMaskedMobile(`+91 ${cleanRegisteredMobile.slice(0, 2)}******${cleanRegisteredMobile.slice(-2)}`);
      setIsEmailOtpModalOpen(true);
      if (Platform.OS !== 'web') {
        Alert.alert('📲 OTP Sent', `Verification code sent to +91 ${cleanRegisteredMobile.slice(0, 2)}******${cleanRegisteredMobile.slice(-2)}.`);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to send OTP to registered mobile.';
      setEmailError(msg);
      setEmailOtpError(msg);
      if (Platform.OS !== 'web') Alert.alert('Error', msg);
    } finally {
      setIsSendingEmailOtp(false);
    }
  };

  const handleConfirmEmailOtp = async () => {
    setEmailOtpError(null);
    const code = emailOtpCode.trim();
    if (!code || code.length !== 6) {
      const msg = 'Please enter the 6-digit OTP code received on your registered mobile.';
      setEmailOtpError(msg);
      if (Platform.OS !== 'web') Alert.alert('Invalid Code', msg);
      return;
    }
    setIsVerifyingEmailOtp(true);
    try {
      let res: { success: boolean; message: string; email?: string; user?: any };
      if (!emailPhoneAuth.isFallback && emailPhoneAuth.confirmationResult) {
        const fbVerified = await emailPhoneAuth.verifyOtp(code);
        if (!fbVerified?.idToken) {
          const msg = emailPhoneAuth.error || 'Incorrect OTP code. Please try again.';
          setEmailOtpError(msg);
          if (Platform.OS !== 'web') Alert.alert('Verification Failed', msg);
          return;
        }
        res = await verifyEmailUpdateOtpApi({
          firebaseIdToken: fbVerified.idToken,
          email: email.trim().toLowerCase(),
        });
      } else {
        res = await verifyEmailUpdateOtpApi({
          otp: code,
          email: email.trim().toLowerCase(),
        });
      }

      if (res.success) {
        setIsEmailOtpModalOpen(false);
        setIsEditingEmail(false);
        setEmailOtpCode('');
        setEmailDevOtp(null);
        setEmailError(null);
        setEmailOtpError(null);
        if (Platform.OS !== 'web') {
          Alert.alert('✅ Email Updated', 'Your email address has been verified and updated successfully.');
        }
        await refreshUser();
      } else {
        const msg = res.message || 'Incorrect OTP code.';
        setEmailOtpError(msg);
        if (Platform.OS !== 'web') Alert.alert('Verification Failed', msg);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to verify OTP.';
      setEmailOtpError(msg);
      if (Platform.OS !== 'web') Alert.alert('Verification Error', msg);
    } finally {
      setIsVerifyingEmailOtp(false);
    }
  };

  const handleInitiateUpiUpdate = async () => {
    setUpiError(null);
    setUpiOtpError(null);
    const cleanUpi = upiId.trim();
    if (cleanUpi && (!cleanUpi.includes('@') || cleanUpi.length < 5)) {
      const msg = 'Please enter a valid UPI ID (e.g. yourname@oksbi or 9876543210@paytm).';
      setUpiError(msg);
      if (Platform.OS !== 'web') Alert.alert('Invalid UPI ID', msg);
      return;
    }
    if (cleanUpi === (user?.upiId || '').trim()) {
      const msg = 'This is already your current registered UPI ID.';
      setUpiError(msg);
      if (Platform.OS !== 'web') Alert.alert('Notice', msg);
      setIsEditingUpi(false);
      return;
    }

    const cleanRegisteredMobile = getCleanMobile(user?.mobile).replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanRegisteredMobile)) {
      const msg = 'No registered 10-digit mobile number found. Please link and verify your mobile number above first.';
      setUpiError(msg);
      if (Platform.OS !== 'web') Alert.alert('Mobile Required', msg);
      return;
    }

    setIsSendingUpiOtp(true);
    setUpiDevOtp(null);
    try {
      const sendRes = await upiPhoneAuth.sendOtp(cleanRegisteredMobile);
      if (!sendRes?.success) {
        const msg = formatFirebasePhoneAuthError(sendRes?.error);
        setUpiError(msg);
        setUpiOtpError(msg);
        if (Platform.OS !== 'web') Alert.alert('Error', msg);
        return;
      }

      setUpiMaskedMobile(`+91 ${cleanRegisteredMobile.slice(0, 2)}******${cleanRegisteredMobile.slice(-2)}`);
      setIsUpiOtpModalOpen(true);
      if (Platform.OS !== 'web') {
        Alert.alert('📲 OTP Sent', `Verification code sent to +91 ${cleanRegisteredMobile.slice(0, 2)}******${cleanRegisteredMobile.slice(-2)}.`);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to send OTP to registered mobile.';
      setUpiError(msg);
      setUpiOtpError(msg);
      if (Platform.OS !== 'web') Alert.alert('Error', msg);
    } finally {
      setIsSendingUpiOtp(false);
    }
  };

  const handleConfirmUpiOtp = async () => {
    setUpiOtpError(null);
    const code = upiOtpCode.trim();
    if (!code || code.length !== 6) {
      const msg = 'Please enter the 6-digit OTP code received on your registered mobile.';
      setUpiOtpError(msg);
      if (Platform.OS !== 'web') Alert.alert('Invalid Code', msg);
      return;
    }
    setIsVerifyingUpiOtp(true);
    try {
      let res: { success: boolean; message: string; upiId?: string; user?: any };
      if (!upiPhoneAuth.isFallback && upiPhoneAuth.confirmationResult) {
        const fbVerified = await upiPhoneAuth.verifyOtp(code);
        if (!fbVerified?.idToken) {
          const msg = upiPhoneAuth.error || 'Incorrect OTP code. Please try again.';
          setUpiOtpError(msg);
          if (Platform.OS !== 'web') Alert.alert('Verification Failed', msg);
          return;
        }
        res = await verifyUpiUpdateOtpApi({
          firebaseIdToken: fbVerified.idToken,
          upiId: upiId.trim(),
        });
      } else {
        res = await verifyUpiUpdateOtpApi({
          otp: code,
          upiId: upiId.trim(),
        });
      }

      if (res.success) {
        setIsUpiOtpModalOpen(false);
        setIsEditingUpi(false);
        setUpiOtpCode('');
        setUpiDevOtp(null);
        setUpiError(null);
        setUpiOtpError(null);
        if (Platform.OS !== 'web') {
          Alert.alert('✅ UPI ID Updated', 'Your UPI ID has been verified and updated successfully. Future sale bills will now use this UPI QR code.');
        }
        await refreshUser();
      } else {
        const msg = res.message || 'Incorrect OTP code.';
        setUpiOtpError(msg);
        if (Platform.OS !== 'web') Alert.alert('Verification Failed', msg);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to verify OTP.';
      setUpiOtpError(msg);
      if (Platform.OS !== 'web') Alert.alert('Verification Error', msg);
    } finally {
      setIsVerifyingUpiOtp(false);
    }
  };

  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId: GOOGLE_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
    scopes: ['openid', 'email', 'profile'],
    prompt: AuthSession.Prompt.SelectAccount,
  });

  React.useEffect(() => {
    if (!response) return;
    const handleOAuthResponse = async () => {
      if (response.type === 'success' && response.authentication?.accessToken) {
        setGoogleLoading(true);
        try {
          const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${response.authentication!.accessToken}` },
          });
          const userInfo = await userInfoRes.json();
          if (!userInfo?.email) {
            Alert.alert('Error', 'Google account email missing. Please try again.');
            return;
          }

          const res = await linkGoogle({
            email: userInfo.email,
            name: userInfo.name || userInfo.given_name,
            photoUrl: userInfo.picture,
            googleId: userInfo.sub,
          });

          if (res.success) {
            setEmail(userInfo.email);
            if (userInfo.picture && !photoUrl) setPhotoUrl(userInfo.picture);
            Alert.alert('✅ Account Linked', res.message || 'Google account linked successfully!');
          } else {
            Alert.alert('Linking Failed', res.message || 'Could not link Google account.');
          }
        } catch (err: any) {
          Alert.alert('Error', err?.response?.data?.message || err?.message || 'Failed to link Google account.');
        } finally {
          setGoogleLoading(false);
        }
      } else if (response.type === 'error') {
        Alert.alert('Error', 'Google auth failed: ' + (response.error?.message || 'Unknown error'));
        setGoogleLoading(false);
      } else if (response.type === 'cancel' || response.type === 'dismiss') {
        setGoogleLoading(false);
      }
    };

    handleOAuthResponse();
  }, [response]);

  const handleLinkGoogle = async () => {
    if (!GOOGLE_CLIENT_ID) {
      Alert.alert('Notice', 'Google Sign-In is not configured.');
      return;
    }
    setGoogleLoading(true);
    try {
      const result = await promptAsync({ showInRecents: true });
      if (result?.type !== 'success') {
        setGoogleLoading(false);
      }
    } catch (err: any) {
      Alert.alert('Error', 'Google sign-in error: ' + (err?.message || 'Please retry.'));
      setGoogleLoading(false);
    }
  };

  const formatMaskedMobile = (rawMobile?: string | null): string => {
    if (!rawMobile) return 'xx*****xxx';
    const clean = rawMobile.replace(/\D/g, '').slice(-10);
    if (clean.length === 10) {
      return `${clean.slice(0, 2)}xxxxx${clean.slice(-3)}`;
    }
    return clean.length >= 5 ? `${clean.slice(0, 2)}xxxxx${clean.slice(-2)}` : 'xxxxx';
  };

  const handleUnlinkGoogle = async () => {
    Alert.alert(
      'Disconnect Google Account',
      `Are you sure you want to disconnect ${user?.email || 'your Google account'} from mobile ${formatMaskedMobile(user?.mobile)}?\n\nA security disconnect notice will be sent to your email, and you will continue logging in via Mobile OTP.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect Account',
          style: 'destructive',
          onPress: async () => {
            setGoogleLoading(true);
            try {
              const res = await unlinkGoogle();
              if (res.success) {
                Alert.alert('✅ Account Disconnected', res.message || 'Google account disconnected successfully.');
              }
            } catch (err: any) {
              Alert.alert('Error', err?.response?.data?.message || err?.message || 'Failed to disconnect Google account.');
            } finally {
              setGoogleLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleSwitchGoogle = async () => {
    Alert.alert(
      'Switch Google Account',
      `Your mobile (${formatMaskedMobile(user?.mobile)}) is currently linked to: \n📧 ${user?.email || 'Current Google Account'}\n\nDisconnecting will send a security alert to your old email, and your new Google account will be attached. Do you want to continue?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue & Switch',
          onPress: () => {
            handleLinkGoogle();
          },
        },
      ]
    );
  };

  const [activeTab, setActiveTab] = useState<'PROFILE' | 'ADDRESSES'>(
    params.tab === 'ADDRESSES' ? 'ADDRESSES' : 'PROFILE'
  );

  React.useEffect(() => {
    if (params.tab === 'ADDRESSES') {
      setActiveTab('ADDRESSES');
    } else if (params.tab === 'PROFILE') {
      setActiveTab('PROFILE');
    }
    if (params.openPassword === 'true') {
      setIsPasswordModalOpen(true);
    }
  }, [params.tab, params.openPassword]);

  // This screen is the single canonical profile for the account — one per mobile number, shared across
  // every role the account holds. Name/email/photo/address all write to the same User row on save.
  const [name, setName] = useState(user?.name ?? '');
  const [userMobile, setUserMobile] = useState(getCleanMobile(user?.mobile) || '');
  const [loginPassword, setLoginPassword] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [isEditingMobile, setIsEditingMobile] = useState(false);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [isSendingEmailVerification, setIsSendingEmailVerification] = useState(false);
  const [farmName, setFarmName] = useState(user?.farmName || user?.name || '');
  const [farmAddress, setFarmAddress] = useState(
    user?.farmAddress || [user?.village, user?.district, user?.state].filter(Boolean).join(', ') || ''
  );
  const [farmMobile, setFarmMobile] = useState(
    getCleanMobile(user?.farmMobile) || getCleanMobile(user?.mobile) || ''
  );
  const [upiId, setUpiId] = useState(user?.upiId || '');
  const [isEditingUpi, setIsEditingUpi] = useState(false);
  const [isSendingUpiOtp, setIsSendingUpiOtp] = useState(false);
  const [isVerifyingUpiOtp, setIsVerifyingUpiOtp] = useState(false);
  const [isUpiOtpModalOpen, setIsUpiOtpModalOpen] = useState(false);
  const [upiOtpCode, setUpiOtpCode] = useState('');
  const [upiDevOtp, setUpiDevOtp] = useState<string | null>(null);
  const [upiMaskedMobile, setUpiMaskedMobile] = useState<string>('');
  const [upiError, setUpiError] = useState<string | null>(null);
  const [upiOtpError, setUpiOtpError] = useState<string | null>(null);
  const [isEmailOtpModalOpen, setIsEmailOtpModalOpen] = useState(false);
  const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);
  const [isVerifyingEmailOtp, setIsVerifyingEmailOtp] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailDevOtp, setEmailDevOtp] = useState<string | null>(null);
  const [emailMaskedMobile, setEmailMaskedMobile] = useState<string>('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailOtpError, setEmailOtpError] = useState<string | null>(null);

  const emailPhoneAuth = useFirebasePhoneAuth({
    hostId: 'fk-recaptcha-email-host',
    verifierGlobalKey: 'recaptchaVerifierEmail',
    fallbackSendOtp: async () => {
      const res = await sendEmailUpdateOtpApi();
      const isLocalhostEnv =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1' ||
          window.location.hostname.includes('192.168.'));
      if (res?.devOtp && isLocalhostEnv) {
        setEmailDevOtp(res.devOtp);
        setEmailOtpCode(String(res.devOtp));
      } else {
        setEmailOtpCode('');
      }
      return res;
    },
  });

  const upiPhoneAuth = useFirebasePhoneAuth({
    hostId: 'fk-recaptcha-upi-host',
    verifierGlobalKey: 'recaptchaVerifierUpi',
    fallbackSendOtp: async () => {
      const res = await sendUpiUpdateOtpApi();
      const isLocalhostEnv =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1' ||
          window.location.hostname.includes('192.168.'));
      if (res?.devOtp && isLocalhostEnv) {
        setUpiDevOtp(res.devOtp);
        setUpiOtpCode(String(res.devOtp));
      } else {
        setUpiOtpCode('');
      }
      return res;
    },
  });
  const [photoUrl, setPhotoUrl] = useState<string | null>(user?.photoUrl ?? null);

  const [whatsappGroupEnabled, setWhatsappGroupEnabled] = useState<boolean>(user?.whatsappGroupEnabled ?? true);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // Labour Family Profile Switcher state (when logged in as Labour role)
  const isLabour = user?.role === 'LABOUR';
  const { data: labourData, refetch: refetchLabour } = useLabourDashboard();
  const [selectedLabourWorkerId, setSelectedLabourWorkerId] = useState<string | null>(null);
  const [selectedFarmerId, setSelectedFarmerId] = useState<string | null>(null);

  const labourWorkersList = useMemo(() => {
    if (!labourData?.profiles) return [];
    return labourData.profiles.map((p) => p.worker);
  }, [labourData]);

  const isUserInteractingRef = React.useRef(false);

  useFocusEffect(
    useCallback(() => {
      refreshUser();
    }, [])
  );

  React.useEffect(() => {
    if (user && !isUploadingPhoto && !isUserInteractingRef.current) {
      setName(user.name || '');
      setEmail(user.email || '');
      setFarmName(user.farmName || user.name || '');
      setFarmAddress(user.farmAddress || [user.village, user.district, user.state].filter(Boolean).join(', ') || '');
      setFarmMobile(getCleanMobile(user.farmMobile) || getCleanMobile(user.mobile) || '');
      setUpiId(user.upiId || '');
      if (user.whatsappGroupEnabled !== undefined) {
        setWhatsappGroupEnabled(user.whatsappGroupEnabled);
      }
      if (user.pincode) setPincode(user.pincode);
      if (user.postOffice) setPostOffice(user.postOffice);
      if (user.district) setDistrict(user.district);
      if (user.state) setState(user.state);
      if (user.photoUrl !== undefined) setPhotoUrl(user.photoUrl ?? null);
    }
  }, [user?.id, user?.upiId, user?.farmName, user?.farmAddress, user?.farmMobile, user?.name, user?.email, user?.whatsappGroupEnabled, user?.photoUrl, isUploadingPhoto]);

  const [pincode, setPincode] = useState(user?.pincode ?? '');
  const [postOffice, setPostOffice] = useState(user?.postOffice ?? '');
  const [district, setDistrict] = useState(user?.district ?? '');
  const [state, setState] = useState(user?.state ?? '');
  const [officeOptions, setOfficeOptions] = useState<PincodeOffice[]>([]);
  const [isPostOfficeExpanded, setIsPostOfficeExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPincodeLoading, setIsPincodeLoading] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      if (Platform.OS === 'web') {
        showAppToast('Please allow photo access to choose a picture.', 'error');
      } else {
        Alert.alert('Permission needed', 'Please allow photo access to choose a picture.');
      }
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled || !result.assets[0]) return;

    const selectedUri = result.assets[0].uri;
    // Show local preview immediately so UI feels instant
    isUserInteractingRef.current = true;
    setPhotoUrl(selectedUri);
    setIsUploadingPhoto(true);

    try {
      // 1. Upload picture to server
      const uploaded = await uploadPhoto(selectedUri);
      const serverPhotoUrl = uploaded.fileUrl;
      setPhotoUrl(serverPhotoUrl);

      // 2. Immediately persist to database (save etc di lod na pave)
      const updated = await updateAddress.mutateAsync({ photoUrl: serverPhotoUrl });

      // 3. Update global user session state
      await updateUser({
        ...(user || {}),
        ...(updated || {}),
        photoUrl: serverPhotoUrl,
      } as any);

      await refreshUser();
      isUserInteractingRef.current = false;
      setIsPhotoModalOpen(false);

      if (Platform.OS === 'web') {
        showAppToast('Profile photo updated successfully!', 'success');
      } else {
        Alert.alert('Success ✨', 'Profile photo updated successfully!');
      }
    } catch (err: any) {
      console.error('[pickPhoto] Auto-upload error:', err);
      const errMsg = err?.response?.data?.message ?? err?.message ?? 'Could not upload photo. Please try again.';
      if (Platform.OS === 'web') {
        showAppToast(`Photo upload failed: ${errMsg}`, 'error');
      } else {
        Alert.alert('Upload Failed', errMsg);
      }
      // Revert to existing user photo if upload fails
      setPhotoUrl(user?.photoUrl ?? null);
      isUserInteractingRef.current = false;
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const fetchLocationFromPincode = async (codeToFetch?: string) => {
    const target = codeToFetch || pincode;
    if (!target || target.length !== 6) {
      setPincodeStatus('⚠️ Please enter a valid 6-digit PIN Code first');
      return;
    }
    setIsPincodeLoading(true);
    setPincodeStatus(null);
    try {
      const result = await lookupPincode(target);
      setOfficeOptions(result.offices);
      setPostOffice(result.postOffice);
      setDistrict(result.district);
      setState(result.state);
      setIsPostOfficeExpanded(true);
      setPincodeStatus(`✨ Address Fetched: ${result.postOffice}, ${result.district}, ${result.state}`);
    } catch (err: any) {
      setPincodeStatus(`❌ ${err?.message ?? 'Could not fetch PIN details'}`);
    } finally {
      setIsPincodeLoading(false);
    }
  };

  const saveProfile = async () => {
    tap();
    setSaveError(null);
    setIsSaved(false);
    const trimmedName = (name || user?.name || 'User').trim();
    if (!trimmedName) {
      setSaveError('❌ Please enter your full name.');
      return;
    }

    if (pincode && pincode.trim().length !== 6) {
      setPincodeStatus('❌ PIN Code must be exactly 6 digits.');
      return;
    }

    // 🔒 Keep interaction lock ON for the ENTIRE save so useEffect cannot
    // reset photoUrl to an old/null value mid-save
    isUserInteractingRef.current = true;
    setIsLoading(true);
    try {
      let finalPhotoUrl = photoUrl;
      // If photo is a newly selected local device URI (file:, blob:, content:, data:), upload it now on Save Profile
      if (photoUrl && /^(file:|blob:|content:|data:)/i.test(photoUrl)) {
        try {
          const uploaded = await uploadPhoto(photoUrl);
          finalPhotoUrl = uploaded.fileUrl;
          // Show server URL immediately in UI (but keep interaction lock)
          setPhotoUrl(finalPhotoUrl);
        } catch (uploadErr: any) {
          console.error('[saveProfile] Photo upload failed:', uploadErr);
          setSaveError(`❌ Photo Upload Failed: ${uploadErr?.response?.data?.message || uploadErr?.message || 'Could not upload photo to server.'}`);
          setIsLoading(false);
          isUserInteractingRef.current = false;
          return;
        }
      }

      const finalFarmName = farmName.trim() || trimmedName;
      const finalFarmAddress = farmAddress.trim() || [user?.village, user?.district, user?.state].filter(Boolean).join(', ') || 'Farm Address';
      const finalFarmMobile = farmMobile.trim() || user?.mobile || '';
      const finalUpiId = upiId.trim();

      const isEmailChanged = Boolean(
        email.trim() &&
        email.trim().toLowerCase() !== (user?.email || '').trim().toLowerCase()
      );

      const payload = {
        name: trimmedName,
        mobile: userMobile.trim() || undefined,
        password: loginPassword.trim() || undefined,
        photoUrl: finalPhotoUrl ?? undefined,
        pincode: pincode.trim() || undefined,
        postOffice: postOffice.trim() || undefined,
        district: district.trim() || undefined,
        state: state.trim() || undefined,
        farmName: finalFarmName,
        farmAddress: finalFarmAddress,
        farmMobile: finalFarmMobile,
        upiId: finalUpiId,
        whatsappGroupEnabled,
      };

      const updated = await updateAddress.mutateAsync(payload);

      if (isEmailChanged) {
        handleSendEmailVerification(email.trim());
      }

      await updateUser({
        ...(user || {}),
        ...(updated || {}),
        ...payload,
        upiId: finalUpiId,
      } as any);

      // ✅ Set final confirmed photoUrl BEFORE unlocking interaction
      const confirmedPhotoUrl = updated?.photoUrl || finalPhotoUrl;
      if (confirmedPhotoUrl) {
        setPhotoUrl(confirmedPhotoUrl);
      }

      // ✅ Unlock THEN refresh — useEffect will sync with correct photoUrl in user store
      isUserInteractingRef.current = false;
      await refreshUser();

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
    } catch (err: any) {
      setSaveError(err?.response?.data?.message ?? err?.message ?? 'Could not save your profile.');
    } finally {
      setIsLoading(false);
      isUserInteractingRef.current = false;
    }
  };

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(user)/(tabs)' as never);
    }
  };

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const isWorker = user?.role === 'LABOUR' || user?.role === 'OPERATOR';

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient colors={theme.gradient} style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} activeOpacity={0.75} onPress={handleGoBack}>
          <Ionicons name="arrow-back" size={22} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {activeTab === 'ADDRESSES'
            ? 'My Registered Addresses'
            : isAdmin
              ? 'System Admin Profile'
              : isWorker
                ? 'Worker & Labour Profile'
                : 'Personal Profile'}
        </Text>
        <View style={{ width: 36 }} />
      </LinearGradient>

      {/* Top Tab Navigation: Personal Profile & Addresses */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'PROFILE' && styles.activeTabBtn]}
          activeOpacity={0.8}
          onPress={() => {
            tap();
            setActiveTab('PROFILE');
          }}
        >
          <Ionicons name="person-outline" size={16} color={activeTab === 'PROFILE' ? theme.primary : '#64748b'} />
          <Text style={[styles.tabText, activeTab === 'PROFILE' && { color: theme.primary, fontFamily: FONT.bold }]}>
            Personal Profile
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'ADDRESSES' && styles.activeTabBtn]}
          activeOpacity={0.8}
          onPress={() => {
            tap();
            setActiveTab('ADDRESSES');
          }}
        >
          <Ionicons name="location-outline" size={16} color={activeTab === 'ADDRESSES' ? theme.primary : '#64748b'} />
          <Text style={[styles.tabText, activeTab === 'ADDRESSES' && { color: theme.primary, fontFamily: FONT.bold }]}>
            Addresses
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'ADDRESSES' ? (
        <AddressesTab theme={theme} />
      ) : (
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* ─── ROLE TYPE 1: SYSTEM ADMIN PROFILE (NO PHOTO) ─── */}
          {isAdmin ? (
            <View style={{ width: '100%', maxWidth: 460, gap: 12 }}>
              <View style={[styles.card, premiumShadow('#0f172a', 'sm')]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="shield-checkmark" size={18} color="#2563eb" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#1e293b' }}>
                      🛡️ System Admin Profile
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b' }}>
                      Official Admin Credentials & Contact Information
                    </Text>
                  </View>
                </View>

                {/* Badges Row */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0' }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#475569' }}>
                      🔑 King ID: {user?.kingId || '—'}
                    </Text>
                  </View>
                  {getCleanMobile(user?.mobile) ? (
                    <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0' }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#475569' }}>
                        📞 Mobile: {getCleanMobile(user?.mobile)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={{ backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#bfdbfe' }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#1d4ed8' }}>
                      👑 Role: {user?.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.inputLabel}>Admin Full Name *</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="System Administrator Name"
                  placeholderTextColor="#94a3b8"
                />

                <Text style={[styles.inputLabel, { marginTop: 10 }]}>Official Email Address</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="admin@farmsking.in"
                  placeholderTextColor="#94a3b8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              {isSaved && (
                <View style={styles.savedNotice}>
                  <Ionicons name="checkmark-circle" size={15} color="#16a34a" />
                  <Text style={styles.savedNoticeText}>Admin Profile Saved Successfully!</Text>
                </View>
              )}
              {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: theme.primary, marginTop: 4 }]}
                onPress={saveProfile}
                disabled={isLoading || updateAddress.isPending}
              >
                {isLoading || updateAddress.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="checkmark-done-circle-outline" size={18} color="#ffffff" />
                    <Text style={styles.saveBtnText}>Save Admin Profile</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          ) : isWorker ? (
            /* ─── ROLE TYPE 2: WORKER PROFILE ─── */
            <View style={{ width: '100%', maxWidth: 460, gap: 12 }}>
              {/* Compact Worker Header Card */}
              <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }, premiumShadow('#0f172a', 'sm')]}>
                <TouchableOpacity
                  style={styles.avatarWrap}
                  activeOpacity={0.85}
                  disabled={isUploadingPhoto}
                  onPress={pickPhoto}
                >
                  <Avatar uri={photoUrl ?? undefined} size={56} />
                  <View style={styles.photoEditBadge}>
                    {isUploadingPhoto ? (
                      <ActivityIndicator size={10} color="#ffffff" />
                    ) : (
                      <Ionicons name="camera" size={11} color="#ffffff" />
                    )}
                  </View>
                </TouchableOpacity>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ flex: 1, minWidth: 0, fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' }} numberOfLines={1}>
                      {user?.name || 'Worker'}
                    </Text>
                    <TouchableOpacity
                      disabled={isUploadingPhoto}
                      onPress={pickPhoto}
                      style={{ flexShrink: 0, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0' }}
                    >
                      <Text style={styles.changePhotoText}>{isUploadingPhoto ? 'Uploading...' : 'Edit Photo'}</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#64748b' }} numberOfLines={1}>
                    King ID: {user?.kingId || '—'}
                  </Text>
                </View>
              </View>

              {/* Worker Personal Details Card */}
              <View style={[styles.card, premiumShadow('#0f172a', 'sm')]}>
                <Text style={styles.inputLabel}>Worker Full Name *</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Full Name"
                  placeholderTextColor="#94a3b8"
                />

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0' }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#475569' }}>
                      🔑 King ID: {user?.kingId || '—'}
                    </Text>
                  </View>
                  {getCleanMobile(user?.mobile) ? (
                    <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#e2e8f0' }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#475569' }}>
                        📞 Mobile: {getCleanMobile(user?.mobile)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* Labour Family Member & Farmer Switcher Section */}
              {labourWorkersList.length > 0 && (
                <View style={{ width: '100%' }}>
                  <LabourFamilySwitcher
                    workers={labourWorkersList}
                    selectedWorkerId={selectedLabourWorkerId}
                    onSelectWorker={(w) => setSelectedLabourWorkerId(w.id)}
                    selectedFarmerId={selectedFarmerId}
                    onSelectFarmer={(fId) => setSelectedFarmerId(fId)}
                    onRefresh={refetchLabour}
                    hideFarmerSwitcher={true}
                    showActiveCard={true}
                    showAddButton={true}
                  />
                </View>
              )}

              {isSaved && (
                <View style={styles.savedNotice}>
                  <Ionicons name="checkmark-circle" size={15} color="#16a34a" />
                  <Text style={styles.savedNoticeText}>Workers Profiles Saved Successfully!</Text>
                </View>
              )}
              {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: '#16a34a', marginTop: 4 }]}
                onPress={async () => {
                  tap();
                  await refetchLabour();
                  await saveProfile();
                }}
                disabled={updateAddress.isPending}
              >
                {updateAddress.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="checkmark-done-circle-outline" size={17} color="#ffffff" />
                    <Text style={styles.saveBtnText}>Save Workers Profiles</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            /* ─── ROLE TYPE 3: REGULAR USER PROFILE (FARMER, ADVISOR, CUSTOMER, GARDENER) ─── */
            <View style={{ width: '100%', maxWidth: 460, gap: 12 }}>

              {/* ── Section 1: Compact Horizontal Profile Card ── */}
              <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }]}>
                <TouchableOpacity
                  style={styles.avatarWrap}
                  activeOpacity={0.85}
                  disabled={isUploadingPhoto}
                  onPress={pickPhoto}
                >
                  <Avatar key={photoUrl ?? 'avatar'} uri={photoUrl ?? undefined} size={58} />
                  <View style={styles.photoEditBadge}>
                    {isUploadingPhoto ? (
                      <ActivityIndicator size={10} color="#ffffff" />
                    ) : (
                      <Ionicons name="camera" size={11} color="#ffffff" />
                    )}
                  </View>
                </TouchableOpacity>
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ flex: 1, minWidth: 0, fontSize: 16, fontFamily: FONT.extraBold, color: '#0f172a' }} numberOfLines={1}>
                      {user?.name || 'User'}
                    </Text>
                    <TouchableOpacity
                      disabled={isUploadingPhoto}
                      onPress={pickPhoto}
                      style={{ flexShrink: 0, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0' }}
                    >
                      {isUploadingPhoto ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <ActivityIndicator size={10} color="#059669" />
                          <Text style={styles.changePhotoText}>Uploading...</Text>
                        </View>
                      ) : (
                        <Text style={styles.changePhotoText}>Edit Photo</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 16, borderWidth: 1, borderColor: '#bfdbfe' }}>
                      <Ionicons name="key-outline" size={11} color="#2563eb" />
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#1d4ed8' }}>King ID: {user?.kingId || '—'}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f0fdf4', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 16, borderWidth: 1, borderColor: '#bbf7d0' }}>
                      <Ionicons name="ribbon-outline" size={11} color="#16a34a" />
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#15803d' }}>{user?.role?.replace('_', ' ') || 'FARMER'}</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* ── Section 2: Personal Details Card ── */}
              <View style={[styles.card, { padding: 16, gap: 12 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 8 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="person" size={14} color="#2563eb" />
                  </View>
                  <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' }}>Personal Details</Text>
                </View>

                {/* Full Name */}
                <View style={{ marginBottom: 6 }}>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#475569', marginBottom: 4 }}>Full Name *</Text>
                  <TextInput
                    style={[styles.input, { height: 40, fontSize: 13, backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }]}
                    value={name}
                    onChangeText={(v) => { isUserInteractingRef.current = true; setName(v); }}
                    placeholder="Your full name"
                    placeholderTextColor="#94a3b8"
                  />
                </View>

                {/* Mobile Link / Add / Update */}
                <View style={{ marginBottom: 6 }}>
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#475569', marginBottom: 4 }}>Mobile Number</Text>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <View style={[styles.input, { flex: 1, height: 40, paddingVertical: 0, paddingHorizontal: 10, backgroundColor: isEditingMobile ? '#ffffff' : '#f8fafc', borderColor: '#e2e8f0', flexDirection: 'row', alignItems: 'center' }]}>
                      <Ionicons name="call-outline" size={16} color="#94a3b8" style={{ marginRight: 6 }} />
                      <TextInput
                        style={{ flex: 1, fontSize: 13, color: '#0f172a' }}
                        value={userMobile}
                        onChangeText={setUserMobile}
                        placeholder="10-digit mobile number"
                        placeholderTextColor="#94a3b8"
                        keyboardType="phone-pad"
                        maxLength={10}
                        editable={isEditingMobile}
                      />
                      {user?.mobile && getCleanMobile(user?.mobile) === userMobile ? <Ionicons name="checkmark-circle" size={16} color="#16a34a" style={{ marginLeft: 4 }} /> : null}
                    </View>
                    {!isEditingMobile ? (
                      <TouchableOpacity
                        style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 12, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1' }}
                        onPress={() => setIsEditingMobile(true)}
                      >
                        <Text style={{ color: '#475569', fontSize: 11.5, fontFamily: FONT.bold }}>Update</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={{ backgroundColor: '#16a34a', paddingHorizontal: 12, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 4 }}
                        onPress={handleSendOtp}
                        disabled={isSendingOtp || userMobile === getCleanMobile(user?.mobile)}
                      >
                        {isSendingOtp ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={{ color: '#FFF', fontSize: 11.5, fontFamily: FONT.bold }}>OTP</Text>}
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Email */}
                {(() => {
                  const isEmailVerified = Boolean(user?.isEmailVerified || (user?.googleId && user?.email && email.toLowerCase() === user?.email?.toLowerCase()));
                  return (
                    <View style={{ marginBottom: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#475569' }}>Email Address</Text>
                        {isEmailVerified ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#dcfce7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill }}>
                            <Ionicons name="checkmark-circle" size={13} color="#16a34a" />
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#15803d' }}>VERIFIED</Text>
                          </View>
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fef3c7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill }}>
                            <Ionicons name="alert-circle-outline" size={13} color="#b45309" />
                            <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#b45309' }}>UNVERIFIED</Text>
                          </View>
                        )}
                      </View>

                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        <View style={[styles.input, { flex: 1, height: 40, paddingVertical: 0, paddingHorizontal: 10, backgroundColor: isEditingEmail ? '#ffffff' : '#f8fafc', borderColor: isEditingEmail ? '#16a34a' : '#e2e8f0', flexDirection: 'row', alignItems: 'center' }]}>
                          <Ionicons name="mail-outline" size={16} color="#94a3b8" style={{ marginRight: 6 }} />
                          <TextInput
                            style={{ flex: 1, fontSize: 13, color: '#0f172a' }}
                            value={email}
                            onChangeText={setEmail}
                            placeholder="yourname@domain.com"
                            placeholderTextColor="#94a3b8"
                            keyboardType="email-address"
                            autoCapitalize="none"
                            editable={isEditingEmail}
                          />
                          {isEmailVerified && !isEditingEmail ? (
                            <Ionicons name="checkmark-circle" size={18} color="#16a34a" style={{ marginLeft: 4 }} />
                          ) : null}
                        </View>

                        {!isEditingEmail ? (
                          <View style={{ flexDirection: 'row', gap: 4 }}>
                            <TouchableOpacity
                              style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 12, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1' }}
                              onPress={() => {
                                setEmailError(null);
                                setIsEditingEmail(true);
                              }}
                            >
                              <Text style={{ color: '#475569', fontSize: 11.5, fontFamily: FONT.bold }}>Update</Text>
                            </TouchableOpacity>
                            {!isEmailVerified && email ? (
                              <TouchableOpacity
                                style={{ backgroundColor: '#16a34a', paddingHorizontal: 10, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center' }}
                                onPress={() => handleInitiateEmailUpdate(email)}
                                disabled={isSendingEmailOtp}
                              >
                                {isSendingEmailOtp ? (
                                  <ActivityIndicator size="small" color="#ffffff" />
                                ) : (
                                  <Text style={{ color: '#ffffff', fontSize: 11, fontFamily: FONT.bold }}>Verify</Text>
                                )}
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        ) : (
                          <View style={{ flexDirection: 'row', gap: 4 }}>
                            <TouchableOpacity
                              style={{ backgroundColor: '#16a34a', paddingHorizontal: 12, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center' }}
                              onPress={() => handleInitiateEmailUpdate(email)}
                              disabled={isSendingEmailOtp}
                            >
                              {isSendingEmailOtp ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                              ) : (
                                <Text style={{ color: '#ffffff', fontSize: 11.5, fontFamily: FONT.bold }}>Save Email</Text>
                              )}
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 10, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1' }}
                              onPress={() => {
                                setEmail(user?.email || '');
                                setEmailError(null);
                                setIsEditingEmail(false);
                              }}
                            >
                              <Text style={{ color: '#64748b', fontSize: 11.5, fontFamily: FONT.bold }}>Cancel</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                      {emailError ? (
                        <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626', marginTop: 6 }}>
                          {emailError}
                        </Text>
                      ) : null}

                      {/* Pending Email Verification Notice */}
                      {user?.pendingEmail ? (
                        <View style={{ backgroundColor: '#fffbeb', borderWidth: 1.5, borderColor: '#fde68a', borderRadius: RADIUS.md, padding: 10, marginTop: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                              <Ionicons name="mail-unread" size={16} color="#d97706" />
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#92400e' }}>
                                Verification Link Sent
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => handleSendEmailVerification(user.pendingEmail!)}
                              disabled={isSendingEmailVerification}
                              style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill }}
                            >
                              <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#b45309' }}>
                                {isSendingEmailVerification ? 'Sending...' : 'Resend Link'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                          <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#78350f', marginTop: 4, lineHeight: 16 }}>
                            A verification link was sent to <Text style={{ fontFamily: FONT.bold, color: '#0f172a' }}>{user.pendingEmail}</Text>. Please click the link to activate. Your current email remains active until confirmed.
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })()}

                {/* UPI ID for Farmer Sale Bill QR Code */}
                <View style={{ marginTop: 8, marginBottom: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#475569' }}>UPI ID (VPA) for Sale Bill QR</Text>
                    {user?.upiId ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#dcfce7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill }}>
                        <Ionicons name="checkmark-circle" size={13} color="#16a34a" />
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#15803d' }}>ACTIVE</Text>
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f1f5f9', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill }}>
                        <Ionicons name="information-circle-outline" size={13} color="#64748b" />
                        <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#64748b' }}>NOT SET (BLANK BOX ON BILL)</Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <View style={[styles.input, { flex: 1, height: 40, paddingVertical: 0, paddingHorizontal: 10, backgroundColor: isEditingUpi ? '#ffffff' : '#f8fafc', borderColor: isEditingUpi ? '#16a34a' : '#e2e8f0', flexDirection: 'row', alignItems: 'center' }]}>
                      <Ionicons name="qr-code-outline" size={16} color="#94a3b8" style={{ marginRight: 6 }} />
                      <TextInput
                        style={{ flex: 1, fontSize: 13, color: '#0f172a' }}
                        value={upiId}
                        onChangeText={setUpiId}
                        placeholder="example@okaxis or 9876543210@upi"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="none"
                        editable={isEditingUpi}
                      />
                      {user?.upiId && !isEditingUpi ? (
                        <Ionicons name="shield-checkmark" size={18} color="#16a34a" style={{ marginLeft: 4 }} />
                      ) : null}
                    </View>

                    {!isEditingUpi ? (
                      <TouchableOpacity
                        style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 12, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1' }}
                        onPress={() => {
                          setUpiError(null);
                          setIsEditingUpi(true);
                        }}
                      >
                        <Text style={{ color: '#475569', fontSize: 11.5, fontFamily: FONT.bold }}>Update</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        <TouchableOpacity
                          style={{ backgroundColor: '#16a34a', paddingHorizontal: 12, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center' }}
                          onPress={handleInitiateUpiUpdate}
                          disabled={isSendingUpiOtp}
                        >
                          {isSendingUpiOtp ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                          ) : (
                            <Text style={{ color: '#ffffff', fontSize: 11.5, fontFamily: FONT.bold }}>Save UPI</Text>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 10, height: 40, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#cbd5e1' }}
                          onPress={() => {
                            setUpiId(user?.upiId || '');
                            setUpiError(null);
                            setIsEditingUpi(false);
                          }}
                        >
                          <Text style={{ color: '#64748b', fontSize: 11.5, fontFamily: FONT.bold }}>Cancel</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                  {upiError ? (
                    <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#dc2626', marginTop: 6 }}>
                      {upiError}
                    </Text>
                  ) : null}
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: '#64748b', marginTop: 4, lineHeight: 14 }}>
                    Your sale bill QR code is generated directly from this UPI ID for buyers to scan and pay you. If left blank, bills display a blank box.
                  </Text>
                </View>

                {/* Link/Unlink/Switch Google Account Security Card */}
                <View style={{ marginTop: 10, padding: 12, borderRadius: RADIUS.md, backgroundColor: user?.googleId ? '#f0fdf4' : '#f8fafc', borderWidth: 1, borderColor: user?.googleId ? '#bbf7d0' : '#e2e8f0', gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="logo-google" size={17} color={user?.googleId ? '#16a34a' : '#64748b'} />
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: user?.googleId ? '#166534' : '#334155' }}>
                        {user?.googleId ? 'Google Account Connected' : 'Google Account Not Connected'}
                      </Text>
                    </View>
                    <View style={{ backgroundColor: user?.googleId ? '#dcfce7' : '#f1f5f9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 }}>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: user?.googleId ? '#15803d' : '#64748b' }}>
                        {user?.googleId ? 'ACTIVE' : 'OPTIONAL'}
                      </Text>
                    </View>
                  </View>

                  {user?.googleId ? (
                    <>
                      <Text style={{ fontSize: 12, fontFamily: FONT.medium, color: '#374151' }}>
                        Connected: <Text style={{ fontFamily: FONT.bold, color: '#111827' }}>{user.email}</Text>
                      </Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#6b7280' }}>
                        Attached to Mobile: <Text style={{ fontFamily: FONT.bold, color: '#166534' }}>{formatMaskedMobile(user.mobile)}</Text>
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                        <TouchableOpacity
                          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fef2f2', borderColor: '#fca5a5', borderWidth: 1, paddingVertical: 8, borderRadius: RADIUS.sm }}
                          onPress={handleUnlinkGoogle}
                          disabled={googleLoading}
                        >
                          {googleLoading ? <ActivityIndicator size="small" color="#dc2626" /> : (
                            <>
                              <Ionicons name="close-circle-outline" size={15} color="#dc2626" />
                              <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#b91c1c' }}>Disconnect</Text>
                            </>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#eff6ff', borderColor: '#93c5fd', borderWidth: 1, paddingVertical: 8, borderRadius: RADIUS.sm }}
                          onPress={handleSwitchGoogle}
                          disabled={googleLoading}
                        >
                          <Ionicons name="swap-horizontal-outline" size={15} color="#2563eb" />
                          <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#1d4ed8' }}>Switch Account</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b', lineHeight: 16 }}>
                        Connect your Google account for seamless 1-click login. A security verification email will confirm attachment to mobile {formatMaskedMobile(user?.mobile)}.
                      </Text>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderWidth: 1, paddingVertical: 8, borderRadius: RADIUS.sm, marginTop: 2 }}
                        onPress={handleLinkGoogle}
                        disabled={googleLoading}
                      >
                        {googleLoading ? <ActivityIndicator size="small" color="#2563eb" /> : (
                          <>
                            <Ionicons name="logo-google" size={15} color="#4285F4" />
                            <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#1e293b' }}>Connect Google Account</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </>
                  )}
                </View>

                {/* ── Security & Account Login Password Card ── */}
                <View style={{ marginTop: 10, padding: 12, borderRadius: RADIUS.md, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="key" size={17} color="#059669" />
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>
                        Account Login Password
                      </Text>
                    </View>
                    <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 }}>
                      <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#15803d' }}>
                        ACTIVE
                      </Text>
                    </View>
                  </View>

                  <Text style={{ fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b', lineHeight: 16 }}>
                    You can sign in with your mobile number & password without waiting for OTP. You can change your password anytime or reset it via mobile OTP.
                  </Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#334155', letterSpacing: 3 }}>
                      ••••••••
                    </Text>
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: '#10b981',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: RADIUS.sm,
                      }}
                      onPress={() => {
                        setPasswordChangeMode('PASSWORD');
                        setOldPassword('');
                        setNewPassword('');
                        setConfirmNewPassword('');
                        setPasswordError(null);
                        setPasswordOtpCode('');
                        setPassOtpSent(false);
                        setIsPasswordModalOpen(true);
                      }}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="create-outline" size={14} color="#ffffff" />
                      <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#ffffff' }}>
                        Change Password
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>



              {/* ── Section: Notifications & Security ── */}
              {!isCustomerRole && (
                <View style={[styles.card, { padding: 16, gap: 12 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 8 }}>
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#f3e8ff', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="settings" size={14} color="#9333ea" />
                    </View>
                    <Text style={{ fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a' }}>Preferences & Security</Text>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' }}>📱 WhatsApp Alerts</Text>
                      <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: '#64748b', marginTop: 2 }}>Receive mandi rates, weather & farm alerts</Text>
                    </View>
                    <Switch
                      value={whatsappGroupEnabled}
                      onValueChange={(v) => { isUserInteractingRef.current = true; setWhatsappGroupEnabled(v); }}
                      trackColor={{ false: '#e2e8f0', true: '#86efac' }}
                      thumbColor={whatsappGroupEnabled ? '#16a34a' : '#94a3b8'}
                    />
                  </View>

                  <View
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#f0fdf4', borderColor: '#bbf7d0', borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, borderRadius: RADIUS.md, marginTop: 4 }}
                  >
                    <Ionicons name="shield-checkmark" size={16} color="#16a34a" />
                    <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: '#166534' }}>Passwordless Mobile OTP Login Active</Text>
                  </View>
                </View>
              )}

              {isSaved && (
                <View style={styles.savedNotice}>
                  <Ionicons name="checkmark-circle" size={15} color="#16a34a" />
                  <Text style={styles.savedNoticeText}>Profile Saved Successfully!</Text>
                </View>
              )}
              {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: theme.primary, marginTop: 4 }]}
                onPress={saveProfile}
                disabled={isLoading || updateAddress.isPending}
              >
                {isLoading || updateAddress.isPending ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="checkmark-done-circle-outline" size={18} color="#ffffff" />
                    <Text style={styles.saveBtnText}>Save Profile</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}


          {/* 📲 Mobile Number OTP Verification Modal */}
          <Modal
            visible={isOtpModalOpen}
            animationType="fade"
            transparent
            onRequestClose={() => setIsOtpModalOpen(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="chatbubble-ellipses" size={20} color="#16a34a" />
                    <Text style={styles.modalTitle}>Verify Mobile OTP</Text>
                  </View>
                  <TouchableOpacity onPress={() => setIsOtpModalOpen(false)}>
                    <Ionicons name="close" size={20} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#475569', marginBottom: 10 }}>
                  Enter the 6-digit verification code sent to: <Text style={{ fontFamily: FONT.bold, color: '#0f172a' }}>+91 {userMobile}</Text>
                </Text>


                <Text style={[styles.inputLabel, { fontSize: 11.5, color: '#334155' }]}>6-Digit OTP Code *</Text>
                <TextInput
                  style={[styles.modalInput, { fontSize: 18, fontFamily: FONT.bold, letterSpacing: 4, textAlign: 'center' }]}
                  value={otpCode}
                  onChangeText={setOtpCode}
                  placeholder="123456"
                  placeholderTextColor="#cbd5e1"
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                />

                {otpError ? (
                  <Text style={{ color: '#ef4444', fontSize: 12, fontFamily: FONT.bold, marginTop: 8 }}>{otpError}</Text>
                ) : null}

                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { backgroundColor: '#16a34a', marginTop: 14 }]}
                  onPress={handleVerifyOtp}
                  disabled={isVerifyingOtp}
                >
                  {isVerifyingOtp ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.modalSubmitText}>Confirm & Update Mobile</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ marginTop: 12, alignItems: 'center' }}
                  onPress={handleSendOtp}
                  disabled={isSendingOtp}
                >
                  <Text style={{ color: '#0284c7', fontSize: 12, fontFamily: FONT.bold }}>
                    {isSendingOtp ? 'Resending...' : 'Didn\'t receive OTP? Resend via SMS'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* 📲 Email Address OTP Verification Modal */}
          <Modal
            visible={isEmailOtpModalOpen}
            animationType="fade"
            transparent
            onRequestClose={() => {
              setIsEmailOtpModalOpen(false);
              setEmailOtpCode('');
            }}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="shield-checkmark" size={20} color="#16a34a" />
                    <Text style={styles.modalTitle}>Confirm Email Update</Text>
                  </View>
                  <TouchableOpacity onPress={() => setIsEmailOtpModalOpen(false)}>
                    <Ionicons name="close" size={20} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#475569', marginBottom: 6 }}>
                  Enter the 6-digit OTP code sent to your registered mobile:{' '}
                  <Text style={{ fontFamily: FONT.bold, color: '#0f172a' }}>{emailMaskedMobile || 'registered mobile'}</Text>
                </Text>

                <View style={{ backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: RADIUS.md, padding: 8, marginBottom: 10 }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#166534' }}>
                    New Email: <Text style={{ fontFamily: FONT.bold }}>{email.trim().toLowerCase()}</Text>
                  </Text>
                </View>

                {emailDevOtp ? (
                  <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: RADIUS.sm, padding: 6, marginBottom: 8 }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#1d4ed8' }}>Dev Test OTP: {emailDevOtp}</Text>
                  </View>
                ) : null}

                <Text style={[styles.inputLabel, { fontSize: 11.5, color: '#334155' }]}>6-Digit OTP Code *</Text>
                <TextInput
                  style={[styles.modalInput, { fontSize: 18, fontFamily: FONT.bold, letterSpacing: 4, textAlign: 'center' }]}
                  value={emailOtpCode}
                  onChangeText={(val) => {
                    setEmailOtpCode(val);
                    if (emailOtpError) setEmailOtpError(null);
                  }}
                  placeholder="123456"
                  placeholderTextColor="#cbd5e1"
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                />

                {emailOtpError ? (
                  <Text style={{ color: '#dc2626', fontSize: 12, fontFamily: FONT.bold, marginTop: 8 }}>
                    {emailOtpError}
                  </Text>
                ) : null}

                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { backgroundColor: '#16a34a', marginTop: 14 }]}
                  onPress={handleConfirmEmailOtp}
                  disabled={isVerifyingEmailOtp}
                >
                  {isVerifyingEmailOtp ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.modalSubmitText}>Confirm & Update Email</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ marginTop: 12, alignItems: 'center' }}
                  onPress={() => handleInitiateEmailUpdate(email)}
                  disabled={isSendingEmailOtp || emailPhoneAuth.resendTimer > 0}
                >
                  <Text style={{ color: emailPhoneAuth.resendTimer > 0 ? '#94a3b8' : '#0284c7', fontSize: 12, fontFamily: FONT.bold }}>
                    {isSendingEmailOtp
                      ? 'Resending...'
                      : emailPhoneAuth.resendTimer > 0
                      ? `Resend OTP in ${emailPhoneAuth.resendTimer}s`
                      : "Didn't receive OTP? Resend via SMS"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* 📲 UPI ID OTP Verification Modal */}
          <Modal
            visible={isUpiOtpModalOpen}
            animationType="fade"
            transparent
            onRequestClose={() => {
              setIsUpiOtpModalOpen(false);
              setUpiOtpCode('');
            }}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="shield-checkmark" size={20} color="#16a34a" />
                    <Text style={styles.modalTitle}>Confirm UPI ID Update</Text>
                  </View>
                  <TouchableOpacity onPress={() => setIsUpiOtpModalOpen(false)}>
                    <Ionicons name="close" size={20} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <Text style={{ fontSize: 12.5, fontFamily: FONT.medium, color: '#475569', marginBottom: 6 }}>
                  Enter the 6-digit OTP code sent to your registered mobile:{' '}
                  <Text style={{ fontFamily: FONT.bold, color: '#0f172a' }}>{upiMaskedMobile || 'registered mobile'}</Text>
                </Text>

                <View style={{ backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: RADIUS.md, padding: 8, marginBottom: 10 }}>
                  <Text style={{ fontSize: 11, fontFamily: FONT.semiBold, color: '#166534' }}>
                    New UPI ID: <Text style={{ fontFamily: FONT.bold }}>{upiId || '(Clear / None)'}</Text>
                  </Text>
                  <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: '#15803d', marginTop: 2 }}>
                    This UPI ID will generate the payment QR code on your sale bills.
                  </Text>
                </View>

                {upiDevOtp ? (
                  <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: RADIUS.sm, padding: 6, marginBottom: 8 }}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#1d4ed8' }}>Dev Test OTP: {upiDevOtp}</Text>
                  </View>
                ) : null}

                <Text style={[styles.inputLabel, { fontSize: 11.5, color: '#334155' }]}>6-Digit OTP Code *</Text>
                <TextInput
                  style={[styles.modalInput, { fontSize: 18, fontFamily: FONT.bold, letterSpacing: 4, textAlign: 'center' }]}
                  value={upiOtpCode}
                  onChangeText={(val) => {
                    setUpiOtpCode(val);
                    if (upiOtpError) setUpiOtpError(null);
                  }}
                  placeholder="123456"
                  placeholderTextColor="#cbd5e1"
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                />

                {upiOtpError ? (
                  <Text style={{ color: '#dc2626', fontSize: 12, fontFamily: FONT.bold, marginTop: 8 }}>
                    {upiOtpError}
                  </Text>
                ) : null}

                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { backgroundColor: '#16a34a', marginTop: 14 }]}
                  onPress={handleConfirmUpiOtp}
                  disabled={isVerifyingUpiOtp}
                >
                  {isVerifyingUpiOtp ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.modalSubmitText}>Confirm & Update UPI ID</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ marginTop: 12, alignItems: 'center' }}
                  onPress={handleInitiateUpiUpdate}
                  disabled={isSendingUpiOtp || upiPhoneAuth.resendTimer > 0}
                >
                  <Text style={{ color: upiPhoneAuth.resendTimer > 0 ? '#94a3b8' : '#0284c7', fontSize: 12, fontFamily: FONT.bold }}>
                    {isSendingUpiOtp
                      ? 'Resending...'
                      : upiPhoneAuth.resendTimer > 0
                      ? `Resend OTP in ${upiPhoneAuth.resendTimer}s`
                      : "Didn't receive OTP? Resend via SMS"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* 🔒 Password Change & Reset Modal */}
          <Modal
            visible={isPasswordModalOpen}
            animationType="fade"
            transparent
            onRequestClose={() => {
              setIsPasswordModalOpen(false);
              setOldPassword('');
              setNewPassword('');
              setConfirmNewPassword('');
              setPasswordOtpCode('');
              setPassOtpSent(false);
              setPasswordError(null);
            }}
          >
            <View style={styles.modalOverlay}>
              <View style={[styles.modalContent, { maxWidth: 440 }]}>
                <View style={styles.modalHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="key" size={20} color="#10b981" />
                    <Text style={styles.modalTitle}>Update Login Password</Text>
                  </View>
                  <TouchableOpacity onPress={() => {
                    setIsPasswordModalOpen(false);
                    setOldPassword('');
                    setNewPassword('');
                    setConfirmNewPassword('');
                    setPasswordOtpCode('');
                    setPassOtpSent(false);
                    setPasswordError(null);
                  }}>
                    <Ionicons name="close" size={20} color="#64748b" />
                  </TouchableOpacity>
                </View>

                {/* Mode Selector */}
                <View style={{
                  flexDirection: 'row',
                  backgroundColor: '#f1f5f9',
                  borderRadius: RADIUS.md,
                  padding: 3,
                  gap: 4,
                  marginBottom: 14,
                }}>
                  <TouchableOpacity
                    style={[{
                      flex: 1,
                      paddingVertical: 7,
                      borderRadius: RADIUS.sm,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }, passwordChangeMode === 'PASSWORD' && { backgroundColor: '#10b981' }]}
                    onPress={() => {
                      setPasswordChangeMode('PASSWORD');
                      setPasswordError(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={[{
                      fontSize: 11.5,
                      fontFamily: FONT.bold,
                      color: '#64748b',
                    }, passwordChangeMode === 'PASSWORD' && { color: '#ffffff' }]}>
                      Using Current Password
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[{
                      flex: 1,
                      paddingVertical: 7,
                      borderRadius: RADIUS.sm,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }, passwordChangeMode === 'OTP' && { backgroundColor: '#10b981' }]}
                    onPress={() => {
                      setPasswordChangeMode('OTP');
                      setPasswordError(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={[{
                      fontSize: 11.5,
                      fontFamily: FONT.bold,
                      color: '#64748b',
                    }, passwordChangeMode === 'OTP' && { color: '#ffffff' }]}>
                      Forgot? Verify via OTP
                    </Text>
                  </TouchableOpacity>
                </View>

                {passwordChangeMode === 'PASSWORD' ? (
                  <>
                    <Text style={[styles.inputLabel, { fontSize: 11.5, color: '#334155' }]}>Current Password *</Text>
                    <TextInput
                      style={[styles.modalInput, { fontSize: 13, fontFamily: FONT.bold }]}
                      value={oldPassword}
                      onChangeText={setOldPassword}
                      placeholder="Enter your current password"
                      placeholderTextColor="#cbd5e1"
                      secureTextEntry
                    />

                    <TouchableOpacity
                      onPress={() => {
                        setPasswordChangeMode('OTP');
                        setPasswordError(null);
                        handleSendPasswordResetOtp();
                      }}
                      style={{ alignSelf: 'flex-end', marginTop: 4, marginBottom: 8 }}
                    >
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#0284c7' }}>
                        Forgot current password? Verify via OTP →
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={{ marginBottom: 10, gap: 10 }}>
                    <View style={{
                      backgroundColor: '#f0fdf4',
                      borderWidth: 1,
                      borderColor: '#bbf7d0',
                      borderRadius: RADIUS.sm,
                      padding: 10,
                      gap: 4,
                    }}>
                      <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#166534' }}>
                        OTP Verification for +91 {userMobile}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#475569', lineHeight: 15 }}>
                        An SMS verification OTP code will be sent to your registered mobile number to authenticate.
                      </Text>
                    </View>

                    {!passOtpSent ? (
                      <TouchableOpacity
                        style={{
                          backgroundColor: '#0284c7',
                          paddingVertical: 9,
                          borderRadius: RADIUS.sm,
                          alignItems: 'center',
                        }}
                        onPress={handleSendPasswordResetOtp}
                        disabled={isSendingPassOtp}
                      >
                        {isSendingPassOtp ? (
                          <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                          <Text style={{ color: '#ffffff', fontSize: 12, fontFamily: FONT.bold }}>
                            Send OTP via SMS
                          </Text>
                        )}
                      </TouchableOpacity>
                    ) : (
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 11, color: '#16a34a', fontFamily: FONT.bold }}>
                          ✓ OTP Dispatched via SMS
                        </Text>
                        <TouchableOpacity
                          onPress={handleSendPasswordResetOtp}
                          disabled={isSendingPassOtp}
                        >
                          <Text style={{ fontSize: 11, color: '#0284c7', fontFamily: FONT.bold }}>
                            {isSendingPassOtp ? 'Resending...' : 'Resend OTP'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    <View>
                      <Text style={[styles.inputLabel, { fontSize: 11.5, color: '#334155' }]}>Enter 4-6 Digit OTP *</Text>
                      <TextInput
                        style={[styles.modalInput, { fontSize: 16, fontFamily: FONT.bold, letterSpacing: 4, textAlign: 'center' }]}
                        value={passwordOtpCode}
                        onChangeText={setPasswordOtpCode}
                        placeholder="------"
                        placeholderTextColor="#cbd5e1"
                        keyboardType="number-pad"
                        maxLength={6}
                      />
                    </View>
                  </View>
                )}

                <Text style={[styles.inputLabel, { fontSize: 11.5, color: '#334155', marginTop: 4 }]}>New Password (Min 8 characters) *</Text>
                <TextInput
                  style={[styles.modalInput, { fontSize: 13, fontFamily: FONT.bold }]}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Enter new 8-character password"
                  placeholderTextColor="#cbd5e1"
                  secureTextEntry
                />

                <Text style={[styles.inputLabel, { fontSize: 11.5, color: '#334155', marginTop: 10 }]}>Confirm New Password *</Text>
                <TextInput
                  style={[styles.modalInput, { fontSize: 13, fontFamily: FONT.bold }]}
                  value={confirmNewPassword}
                  onChangeText={setConfirmNewPassword}
                  placeholder="Re-enter new password"
                  placeholderTextColor="#cbd5e1"
                  secureTextEntry
                />

                {passwordError ? (
                  <Text style={{ color: '#ef4444', fontSize: 12, fontFamily: FONT.bold, marginTop: 8 }}>{passwordError}</Text>
                ) : null}

                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { backgroundColor: '#10b981', marginTop: 16 }]}
                  onPress={handleChangePassword}
                  disabled={isChangingPassword}
                >
                  {isChangingPassword ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.modalSubmitText}>Save New Password</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </Modal>


        </ScrollView>
      )}

      {isPhotoModalOpen && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Profile Photo</Text>
              <TouchableOpacity onPress={() => setIsPhotoModalOpen(false)}>
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.browsePhotoBtn, { borderColor: theme.primary }]}
              activeOpacity={0.8}
              disabled={isUploadingPhoto}
              onPress={pickPhoto}
            >
              {isUploadingPhoto ? (
                <ActivityIndicator color={theme.primary} size="small" />
              ) : (
                <>
                  <Ionicons name="image-outline" size={17} color={theme.primary} />
                  <Text style={[styles.browsePhotoBtnText, { color: theme.primary }]}>Choose Photo from Device</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

function AddressesTab({ theme }: { theme: (typeof RoleThemes)['FARMER'] }) {
  const { data: addresses = [], isLoading } = useMyAddresses();
  const deleteAddress = useDeleteAddress();
  const setDefaultAddress = useSetDefaultAddress();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<CustomerAddress | null>(null);

  const removeAddress = (id: string) => {
    tap();
    deleteAddress.mutate(id);
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={{ width: '100%', maxWidth: 460, gap: 12 }}>
        <TouchableOpacity
          style={[styles.addAddressCta, { borderColor: theme.primary }]}
          activeOpacity={0.85}
          onPress={() => { tap(); setEditingAddress(null); setIsAddOpen(true); }}
        >
          <Ionicons name="add-circle" size={20} color={theme.primary} />
          <Text style={[styles.addAddressCtaText, { color: theme.primary }]}>Add New Registered Address</Text>
        </TouchableOpacity>

        {isLoading ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 20 }} />
        ) : addresses.length === 0 ? (
          <Text style={styles.addressEmptyText}>No registered addresses found. Add an address to proceed with orders.</Text>
        ) : (
          addresses.map((addr) => (
            <View key={addr.id} style={[styles.addressCard, premiumShadow('#0f172a', 'sm')]}>
              <View style={styles.addressCardHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={styles.addressTagBadge}>
                    <Text style={styles.addressTagText}>{addr.tag}</Text>
                  </View>
                  {addr.isDefault ? (
                    <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                      <Text style={{ fontSize: 9.5, fontFamily: FONT.extraBold, color: '#b45309' }}>⭐ DEFAULT</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={{ backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.pill }}
                      onPress={() => {
                        tap();
                        setDefaultAddress.mutate(addr.id);
                      }}
                    >
                      <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#0369a1' }}>Set as Default</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <TouchableOpacity onPress={() => { tap(); setEditingAddress(addr); setIsAddOpen(true); }}>
                    <Ionicons name="pencil" size={15} color={theme.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => removeAddress(addr.id)}>
                    <Ionicons name="trash-outline" size={16} color="#dc2626" />
                  </TouchableOpacity>
                </View>
              </View>
              {addr.name ? <Text style={[styles.addressLine, { fontFamily: FONT.extraBold, color: '#0f172a', marginBottom: 2 }]}>👤 {addr.name}</Text> : null}
              <Text style={styles.addressLine}>{addr.line}</Text>
              <Text style={styles.addressMeta}>{addr.postOffice}, {addr.district}, {addr.state} - {addr.pincode}</Text>
              {addr.mobile ? <Text style={styles.addressMeta}>📞 {addr.mobile}</Text> : null}
            </View>
          ))
        )}
      </View>

      <AddAddressModal
        theme={theme}
        visible={isAddOpen}
        editingAddress={editingAddress}
        onClose={() => { setIsAddOpen(false); setEditingAddress(null); }}
      />
    </ScrollView>
  );
}

function AddAddressModal({
  theme,
  visible,
  editingAddress,
  onClose,
}: {
  theme: (typeof RoleThemes)['FARMER'];
  visible: boolean;
  editingAddress?: CustomerAddress | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const createAddress = useCreateAddress();
  const updateAddress = useUpdateAddress();
  const [tag, setTag] = useState<'HOME' | 'FARM' | 'WORK'>('HOME');
  const [fullName, setFullName] = useState(user?.name ?? '');
  const [line, setLine] = useState('');
  const [locality, setLocality] = useState('');
  const [mobile, setMobile] = useState(getCleanMobile(user?.mobile));
  const [pincode, setPincode] = useState('');
  const [postOffice, setPostOffice] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [officeOptions, setOfficeOptions] = useState<PincodeOffice[]>([]);
  const [isPostOfficeExpanded, setIsPostOfficeExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  React.useEffect(() => {
    if (editingAddress) {
      setTag(editingAddress.tag);
      setFullName(user?.name || '');
      setLine(editingAddress.line);
      setMobile(editingAddress.mobile || getCleanMobile(user?.mobile));
      setPincode(editingAddress.pincode);
      setPostOffice(editingAddress.postOffice);
      setDistrict(editingAddress.district);
      setState(editingAddress.state);
    } else {
      reset();
    }
  }, [editingAddress, visible]);

  const reset = () => {
    setTag('HOME');
    setFullName(user?.name ?? '');
    setLine('');
    setLocality('');
    setMobile(getCleanMobile(user?.mobile));
    setPincode('');
    setPostOffice('');
    setDistrict('');
    setState('');
    setOfficeOptions([]);
    setStatus(null);
  };

  const fetchAddress = async (code: string) => {
    setIsLoading(true);
    setStatus(null);
    try {
      const result = await lookupPincode(code);
      setOfficeOptions(result.offices);
      setPostOffice(result.postOffice);
      setDistrict(result.district);
      setState(result.state);
      setIsPostOfficeExpanded(true);
    } catch (err: any) {
      setStatus(`❌ ${err?.message ?? 'Could not fetch PIN details'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!line.trim()) {
      setStatus('❌ Enter the address line (house/street/farm plot).');
      return;
    }
    if (!postOffice || !district || !state) {
      setStatus('❌ Fetch the address from the PIN code first.');
      return;
    }
    tap();
    try {
      const addressText = locality.trim() ? `${line.trim()}, ${locality.trim()}` : line.trim();
      const fullAddressLine = fullName.trim() ? `${fullName.trim()} - ${addressText}` : addressText;

      if (editingAddress) {
        await updateAddress.mutateAsync({
          id: editingAddress.id,
          payload: { tag, line: fullAddressLine, mobile: mobile.trim() || undefined, postOffice, district, state, pincode },
        });
      } else {
        await createAddress.mutateAsync({ tag, line: fullAddressLine, mobile: mobile.trim() || undefined, postOffice, district, state, pincode });
      }
      reset();
      onClose();
    } catch (err: any) {
      setStatus(`❌ ${err?.response?.data?.message ?? 'Could not save this address.'}`);
    }
  };

  const isPending = createAddress.isPending || updateAddress.isPending;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { reset(); onClose(); }}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingAddress ? 'Edit Registered Address' : 'Add Registered Address'}</Text>
            <TouchableOpacity onPress={() => { reset(); onClose(); }}>
              <Ionicons name="close-circle" size={24} color="#64748b" />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            {(['HOME', 'FARM', 'WORK'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.tagChip, tag === t && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                onPress={() => setTag(t)}
              >
                <Text style={[styles.tagChipText, tag === t && { color: '#ffffff' }]}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>Full Name / Contact Person</Text>
          <TextInput
            style={styles.modalInput}
            placeholder="Recipient full name *"
            placeholderTextColor="#94a3b8"
            value={fullName}
            onChangeText={setFullName}
          />

          <Text style={[styles.inputLabel, { marginTop: 10 }]}>Address Line *</Text>
          <TextInput
            style={styles.modalInput}
            placeholder="House no, street / farm plot"
            placeholderTextColor="#94a3b8"
            value={line}
            onChangeText={setLine}
          />

          <Text style={[styles.inputLabel, { marginTop: 10 }]}>Locality / Area / Landmark (Optional)</Text>
          <TextInput
            style={styles.modalInput}
            placeholder="e.g. Near Water Tank / Main Road / Colony Name"
            placeholderTextColor="#94a3b8"
            value={locality}
            onChangeText={setLocality}
          />

          <Text style={[styles.inputLabel, { marginTop: 10 }]}>Delivery Mobile Number</Text>
          <TextInput
            style={styles.modalInput}
            placeholder="10-digit mobile number for delivery *"
            placeholderTextColor="#94a3b8"
            keyboardType="phone-pad"
            maxLength={10}
            value={mobile}
            onChangeText={setMobile}
          />

          <Text style={[styles.inputLabel, { marginTop: 10 }]}>PIN Code</Text>
          <View style={styles.pincodeRow}>
            <View style={[styles.inputWrap, { flex: 1, backgroundColor: '#f8fafc' }]}>
              <TextInput
                style={styles.input}
                placeholder="6-digit PIN"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                maxLength={6}
                value={pincode}
                onChangeText={(t) => { setPincode(t); if (t.length === 6) fetchAddress(t); }}
              />
            </View>
            <TouchableOpacity
              style={[styles.fetchBtn, { backgroundColor: theme.primary }]}
              activeOpacity={0.8}
              disabled={isLoading || pincode.length !== 6}
              onPress={() => fetchAddress(pincode)}
            >
              {isLoading ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={styles.fetchBtnText}>Fetch</Text>}
            </TouchableOpacity>
          </View>

          <Text style={styles.inputLabel}>Post Office / Locality</Text>
          {officeOptions.length > 0 ? (
            postOffice && !isPostOfficeExpanded ? (
              <TouchableOpacity
                style={[styles.selectedOfficeCard, { borderColor: theme.primary, backgroundColor: theme.primaryLight ?? '#f0fdf4' }]}
                activeOpacity={0.85}
                onPress={() => {
                  tap();
                  setIsPostOfficeExpanded(true);
                }}
              >
                <Ionicons name="checkmark-circle" size={18} color={theme.primary} />
                <Text style={[styles.selectedOfficeText, { color: theme.primary }]} numberOfLines={1}>
                  {postOffice} ({district})
                </Text>
                <View style={[styles.changePill, { borderColor: theme.primary }]}>
                  <Text style={[styles.changePillText, { color: theme.primary }]}>Change</Text>
                  <Ionicons name="chevron-down" size={12} color={theme.primary} />
                </View>
              </TouchableOpacity>
            ) : (
              <View style={styles.expandedOfficeList}>
                {officeOptions.map((office) => {
                  const isSelected = postOffice === office.name;
                  return (
                    <TouchableOpacity
                      key={office.name}
                      style={[
                        styles.expandedOfficeCard,
                        isSelected && { backgroundColor: theme.primaryLight ?? '#f0fdf4', borderColor: theme.primary },
                      ]}
                      onPress={() => {
                        tap();
                        setPostOffice(office.name);
                        setDistrict(office.district);
                        setState(office.state);
                        setIsPostOfficeExpanded(false);
                      }}
                    >
                      <Ionicons
                        name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                        size={16}
                        color={isSelected ? theme.primary : '#94a3b8'}
                      />
                      <Text style={[styles.expandedOfficeText, isSelected && { color: theme.primary, fontFamily: FONT.bold }]}>
                        {office.name} ({office.district})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )
          ) : (
            <TextInput style={styles.modalInput} value={postOffice} onChangeText={setPostOffice} placeholder="Auto-filled from PIN" placeholderTextColor="#94a3b8" />
          )}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>District</Text>
              <View style={styles.readOnlySelector}>
                <Ionicons name="location-outline" size={16} color="#64748b" />
                <Text style={styles.readOnlyText} numberOfLines={1}>{district || '—'}</Text>
                <Ionicons name="lock-closed-outline" size={13} color="#94a3b8" />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>State</Text>
              <View style={styles.readOnlySelector}>
                <Text style={styles.readOnlyText} numberOfLines={1}>{state || '—'}</Text>
                <Ionicons name="lock-closed-outline" size={13} color="#94a3b8" />
              </View>
            </View>
          </View>

          {status ? <Text style={styles.errorText}>{status}</Text> : null}

          <TouchableOpacity style={[styles.modalSubmitBtn, { backgroundColor: theme.primary }]} onPress={handleSave} disabled={isPending}>
            {isPending ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.modalSubmitText}>{editingAddress ? 'Update Address' : 'Save Address'}</Text>}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  headerBar: {
    paddingTop: Platform.OS === 'web' ? 18 : 44,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: '#ffffff', fontSize: 17, fontFamily: FONT.extraBold },
  tabContainer: { flexDirection: 'row', backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  tabBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  activeTabBtn: { borderBottomColor: '#16a34a' },
  tabText: { fontSize: 13, fontFamily: FONT.bold, color: '#64748b' },
  addAddressCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#ffffff', borderRadius: RADIUS.lg, paddingVertical: 12, borderWidth: 1.5 },
  addAddressCtaText: { fontSize: 14, fontFamily: FONT.bold },
  addressEmptyText: { fontSize: 12.5, fontFamily: FONT.medium, color: '#94a3b8', textAlign: 'center', marginTop: 20 },
  addressCard: { backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: SPACING.md, gap: 6 },
  addressCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addressTagBadge: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.xs },
  addressTagText: { fontSize: 10, fontFamily: FONT.bold, color: '#475569' },
  addressLine: { fontSize: 13.5, fontFamily: FONT.semiBold, color: '#0f172a' },
  addressMeta: { fontSize: 11.5, fontFamily: FONT.medium, color: '#64748b' },
  tagChip: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc' },
  tagChipText: { fontSize: 11, fontFamily: FONT.bold, color: '#64748b' },
  scrollContent: { padding: 10, paddingBottom: 20, alignItems: 'center' },
  card: { width: '100%', maxWidth: 460, backgroundColor: '#ffffff', borderRadius: RADIUS.lg, padding: SPACING.lg, ...premiumShadow('#0f172a', 'sm') },
  avatarSection: { alignItems: 'center', marginBottom: 8 },
  avatarWrap: { position: 'relative', marginBottom: 4 },
  photoEditBadge: { position: 'absolute', bottom: 2, right: 2, backgroundColor: '#16a34a', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#ffffff' },
  changePhotoBtn: { marginTop: 4 },
  sectionHeaderTitle: { fontSize: 14, fontFamily: FONT.extraBold, color: '#0f172a', marginBottom: 10 },
  officeOptionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#ffffff' },
  officeOptionText: { fontSize: 13, fontFamily: FONT.medium, color: '#334155' },
  singleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 6,
    flexWrap: 'wrap',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  metaNameText: {
    fontSize: 13,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  metaKingIdText: {
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  metaMobileText: {
    fontSize: 12,
    fontFamily: FONT.semiBold,
    color: '#475569',
  },
  metaDot: {
    fontSize: 12,
    color: '#94a3b8',
    fontFamily: FONT.bold,
    marginHorizontal: 1,
  },
  avatarRingBig: { width: 58, height: 58, borderRadius: 29, borderWidth: 2.5, borderColor: '#16a34a', alignItems: 'center', justifyContent: 'center', position: 'relative', marginBottom: 4 },
  cameraBadge: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#16a34a', position: 'absolute', bottom: 0, right: 0, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#ffffff' },
  changePhotoText: { fontSize: 11, fontFamily: FONT.bold, color: '#16a34a' },
  browsePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    marginBottom: 6,
  },
  browsePhotoBtnText: { fontSize: 13, fontFamily: FONT.bold },
  expandedOfficeList: {
    gap: 6,
    marginVertical: 4,
  },
  expandedOfficeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  expandedOfficeText: {
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#334155',
  },
  selectedOfficeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
  },
  selectedOfficeText: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  changePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  changePillText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  officeChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  officeChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#f8fafc' },
  officeChipText: { fontSize: 11.5, fontFamily: FONT.semiBold, color: '#334155' },
  notificationRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, paddingVertical: 4 },
  rowIconBg: { width: 32, height: 32, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 13, fontFamily: FONT.bold, color: '#0f172a' },
  rowSubLabel: { fontSize: 11, fontFamily: FONT.medium, color: '#94a3b8', marginTop: 1 },
  pincodeRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  fetchBtn: { height: 42, paddingHorizontal: 12, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  fetchBtnText: { color: '#ffffff', fontSize: 12.5, fontFamily: FONT.bold },
  pincodeStatusText: { fontSize: 11, fontFamily: FONT.bold, color: '#15803d', marginTop: 5 },
  inputLabel: { fontSize: 12, fontFamily: FONT.bold, color: '#334155', marginTop: 10, marginBottom: 4 },
  inputWrap: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: RADIUS.md, backgroundColor: '#ffffff', paddingHorizontal: 10 },
  input: { flex: 1, paddingVertical: 6, fontSize: 13.5, fontFamily: FONT.medium, color: '#0f172a' },
  printingHeaderBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 12,
    gap: 4,
  },
  printingTitle: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#15803d',
  },
  printingLabel: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#0f172a',
    marginBottom: 4,
  },
  readOnlySelector: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
  },
  readOnlyText: { flex: 1, fontSize: 13, fontFamily: FONT.bold, color: '#475569' },
  whatsappGroupToggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 14,
  },
  whatsappGroupToggleTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  whatsappGroupToggleSubtitle: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  errorText: { color: '#dc2626', fontFamily: FONT.semiBold, fontSize: 12.5, marginTop: 8 },
  saveBtn: { marginTop: 18, borderRadius: RADIUS.md, paddingVertical: 12, alignItems: 'center' },
  saveBtnText: { color: '#ffffff', fontSize: 14.5, fontFamily: FONT.bold },
  familyHeadSummaryCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    borderRadius: RADIUS.md,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginTop: 4,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  familyHeadBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  familyHeadNameText: {
    fontSize: 13.5,
    fontFamily: FONT.extraBold,
    color: '#0f172a',
  },
  familyHeadTag: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADIUS.pill,
  },
  familyHeadTagText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  familyHeadMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  familyHeadMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  familyHeadMetaLabel: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#64748b',
  },
  familyHeadMetaValue: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
    color: '#0f172a',
  },
  savedNotice: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f0fdf4', padding: 8, borderRadius: RADIUS.md, marginTop: 10 },
  savedNoticeText: { color: '#16a34a', fontSize: 12, fontFamily: FONT.bold },
  modalOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 20, zIndex: 999 },
  modalContent: { width: '100%', maxWidth: 460, backgroundColor: '#ffffff', borderRadius: RADIUS.xl, padding: SPACING.xl },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { fontSize: 15, fontFamily: FONT.bold, color: '#0f172a' },
  modalInput: { borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13.5, color: '#0f172a', backgroundColor: '#f8fafc' },
  modalSubmitBtn: { marginTop: 16, borderRadius: RADIUS.md, paddingVertical: 12, alignItems: 'center' },
  modalSubmitText: { color: '#ffffff', fontFamily: FONT.bold, fontSize: 14.5 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 10 },
  presetItemWrap: { alignItems: 'center', gap: 4, width: 62 },
  presetItem: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
  presetLabel: { fontSize: 9.5, fontFamily: FONT.semiBold, color: '#64748b' },
});
