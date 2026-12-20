import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { FONT, RADIUS, SPACING } from '@/constants/theme';
import { resolveMediaUrl } from '@/src/api/client';
import { uploadPhoto } from '@/src/api/uploads.api';
import { CropRemarksSection } from '@/components/CropRemarksSection';
import { uploadSingleCropMedia } from '@/src/utils/crop-media';
import { useAvailableAdvisors, useAvailableAdvisorsForCrop } from '@/src/hooks/useAdvisorAssignments';
import { useCreateCropProblem, useSubmitCropProblemMedia } from '@/src/hooks/useCropProblems';
import { CropCycle } from '@/src/types/api';
import { showAppToast } from '@/src/components/GlobalToastHost';

const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150';

interface OneTimeAppointmentModalProps {
  visible: boolean;
  crop: CropCycle | null;
  onClose: () => void;
}

export function OneTimeAppointmentModal({ visible, crop, onClose }: OneTimeAppointmentModalProps) {
  const { data: cropAdvisors, isLoading: loadingCropAdvisors } = useAvailableAdvisorsForCrop(
    visible && crop?.id ? crop.id : '',
  );
  const { data: allAdvisors, isLoading: loadingAllAdvisors } = useAvailableAdvisors(visible);
  const createProblem = useCreateCropProblem();
  const submitMedia = useSubmitCropProblemMedia();

  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [bookedProblemId, setBookedProblemId] = useState<string | null>(null);
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadedVideo, setUploadedVideo] = useState<string | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  const doctors = useMemo(() => {
    const list = Array.isArray(cropAdvisors) && cropAdvisors.length > 0 ? cropAdvisors : allAdvisors ?? [];
    return list;
  }, [cropAdvisors, allAdvisors]);

  const selectedDoctor = useMemo(
    () => doctors.find((d: any) => d.id === selectedDoctorId) ?? doctors[0] ?? null,
    [doctors, selectedDoctorId],
  );

  const consultationFee =
    selectedDoctor?.feePerConsultation !== undefined && selectedDoctor?.feePerConsultation !== null
      ? Number(selectedDoctor.feePerConsultation)
      : 150;

  const resetAndClose = () => {
    setBookedProblemId(null);
    setUploadedPhotos([]);
    setUploadedVideo(null);
    setAudioUri(null);
    setTitle('');
    setDescription('');
    onClose();
  };

  const handleBookAndPay = async () => {
    if (!crop?.id || !selectedDoctor?.id) {
      const msg = 'Please select a Crop Doctor first.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Select Doctor', msg);
      return;
    }
    if (!title.trim() || !description.trim()) {
      const msg = 'Please enter the issue title and problem details.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Missing Details', msg);
      return;
    }

    try {
      const created = await createProblem.mutateAsync({
        cropCycleId: crop.id,
        advisorId: selectedDoctor.id,
        title: title.trim(),
        description: description.trim(),
        isOneTimeAppointment: true,
        payWithWallet: false,
        awaitingMedia: true,
      });
      setBookedProblemId(created.id);
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Could not book appointment.';
      Platform.OS === 'web' ? showAppToast(errMsg, 'info') : Alert.alert('Error', errMsg);
    }
  };

  const handlePickMedia = async (type: 'PHOTO' | 'VIDEO') => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (permission.status !== 'granted') {
        const msg = 'Media permission is required to upload crop photos or video.';
        Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Permission Needed', msg);
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: type === 'VIDEO' ? ImagePicker.MediaTypeOptions.Videos : ImagePicker.MediaTypeOptions.Images,
        quality: 0.75,
        allowsMultipleSelection: type === 'PHOTO',
      });

      if (result.canceled || !result.assets?.length) return;

      setIsUploadingMedia(true);
      for (const asset of result.assets) {
        const uploaded = await uploadPhoto(asset.uri);
        const uploadedUrl = uploaded?.fileUrl || (uploaded as any)?.url;
        if (uploadedUrl) {
          if (type === 'VIDEO') {
            setUploadedVideo(uploadedUrl);
          } else {
            setUploadedPhotos((prev) => [...prev, uploadedUrl].slice(0, 6));
          }
        }
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Could not upload media.';
      Platform.OS === 'web' ? showAppToast(errMsg, 'info') : Alert.alert('Upload Failed', errMsg);
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleSendToDoctor = async () => {
    if (!bookedProblemId) return;
    if (uploadedPhotos.length === 0 && !uploadedVideo && !audioUri) {
      const msg = 'Please add at least 1 crop photo, video, or voice message so the doctor can inspect and advise.';
      Platform.OS === 'web' ? showAppToast(msg, 'info') : Alert.alert('Media Required', msg);
      return;
    }

    try {
      let uploadedAudioUrl: string | undefined;
      if (audioUri) {
        uploadedAudioUrl = await uploadSingleCropMedia(audioUri, {
          cropId: crop?.id,
          mediaType: 'AUDIO',
          filenamePrefix: 'quick_consult_voice',
        });
      }
      await submitMedia.mutateAsync({
        id: bookedProblemId,
        payload: {
          photoUrls: uploadedPhotos,
          videoUrl: uploadedVideo ?? undefined,
          ...(uploadedAudioUrl ? { audioUrl: uploadedAudioUrl } : {}),
        },
      });
      resetAndClose();
      const okMsg =
        'Sent! Your doctor will review and send your prescription soon.';
      Platform.OS === 'web' ? showAppToast(okMsg, 'info') : Alert.alert('Sent to Doctor', okMsg);
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Could not send request to doctor.';
      Platform.OS === 'web' ? showAppToast(errMsg, 'info') : Alert.alert('Error', errMsg);
    }
  };

  const isLoading = loadingCropAdvisors || loadingAllAdvisors;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={resetAndClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {bookedProblemId ? 'Add Photos & Video' : 'Quick Consultation'}
              </Text>
              <Text style={styles.subtitle}>
                {bookedProblemId
                  ? 'Upload photos or video for your doctor'
                  : 'One-time doctor check & prescription'}
              </Text>
            </View>
            <TouchableOpacity onPress={resetAndClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {crop && (
            <View style={styles.selectedCropCard}>
              <View style={styles.selectedCropIcon}>
                <Ionicons name="leaf" size={18} color="#00ff87" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedCropLabel}>SELECTED CROP</Text>
                <Text style={styles.selectedCropName} numberOfLines={1}>
                  {crop.cropName}
                  {crop.variety ? ` (${crop.variety})` : ''}
                </Text>
                <Text style={styles.selectedCropMeta} numberOfLines={1}>
                  {crop.stage ? `Stage: ${crop.stage}` : 'Active Crop'}
                  {(crop as any).plot?.name ? ` • ${(crop as any).plot.name}` : ''}
                </Text>
              </View>
            </View>
          )}

          {!bookedProblemId ? (
            <>
              <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
                <View style={styles.infoBanner}>
                  <Ionicons name="information-circle" size={16} color="#38bdf8" />
                  <Text style={styles.infoText}>
                    Book first, then upload photos or video. Reminder after 2h • Refund after 24h.
                  </Text>
                </View>

                <Text style={styles.label}>Select Crop Doctor</Text>
                {isLoading ? (
                  <ActivityIndicator color="#00ff87" style={{ marginVertical: 16 }} />
                ) : doctors.length === 0 ? (
                  <Text style={styles.emptyText}>No Crop Doctors available right now.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                    {doctors.map((doc: any) => {
                      const isSelected = selectedDoctor?.id === doc.id;
                      const fee =
                        doc.feePerConsultation !== undefined && doc.feePerConsultation !== null
                          ? Number(doc.feePerConsultation)
                          : 150;
                      return (
                        <TouchableOpacity
                          key={doc.id}
                          style={[styles.doctorCard, isSelected && styles.doctorCardActive]}
                          onPress={() => setSelectedDoctorId(doc.id)}
                        >
                          <Image
                            source={{ uri: resolveMediaUrl(doc.photoUrl) || DEFAULT_AVATAR }}
                            style={styles.avatar}
                          />
                          <Text style={styles.docName} numberOfLines={1}>
                            Dr. {doc.name}
                          </Text>
                          <Text style={styles.docSpec} numberOfLines={1}>
                            {doc.specialization || 'Crop Doctor'}
                          </Text>
                          <View style={styles.feePill}>
                            <Text style={styles.feeText}>{fee > 0 ? `₹${fee}` : 'Free'}</Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                <Text style={styles.label}>Issue Title</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Yellow leaves on lower stem"
                  placeholderTextColor="#64748b"
                  value={title}
                  onChangeText={setTitle}
                />

                <Text style={styles.label}>Describe Problem</Text>
                <TextInput
                  style={[styles.input, { minHeight: 86, textAlignVertical: 'top' }]}
                  placeholder="Explain symptoms, crop age, and recent sprays..."
                  placeholderTextColor="#64748b"
                  multiline
                  value={description}
                  onChangeText={setDescription}
                />

                {consultationFee > 0 && (
                  <View style={styles.walletRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.walletTitle}>Fee: ₹{consultationFee}</Text>
                      <Text style={styles.walletSub}>Direct payment only. Full refund if no reply within 24h.</Text>
                    </View>
                  </View>
                )}
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity style={styles.cancelBtn} onPress={resetAndClose}>
                  <Text style={styles.cancelText}>Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitBtn, createProblem.isPending && { opacity: 0.6 }]}
                  disabled={createProblem.isPending || !selectedDoctor}
                  onPress={handleBookAndPay}
                >
                  {createProblem.isPending ? (
                    <ActivityIndicator color="#052e16" size="small" />
                  ) : (
                    <Text style={styles.submitText}>
                      {consultationFee > 0
                        ? `Pay ₹${consultationFee} & Continue`
                        : 'Continue to Add Photos'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                <View style={styles.successBanner}>
                  <Ionicons name="checkmark-circle" size={18} color="#00ff87" />
                  <Text style={styles.successText}>
                    Booked! Add crop photos or a short video for Dr. {selectedDoctor?.name}.
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                  <TouchableOpacity
                    style={styles.uploadBtn}
                    disabled={isUploadingMedia}
                    onPress={() => handlePickMedia('PHOTO')}
                  >
                    <Ionicons name="camera-outline" size={18} color="#38bdf8" />
                    <Text style={styles.uploadBtnText}>Add Crop Photos ({uploadedPhotos.length}/6)</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.uploadBtn}
                    disabled={isUploadingMedia}
                    onPress={() => handlePickMedia('VIDEO')}
                  >
                    <Ionicons name="videocam-outline" size={18} color="#a78bfa" />
                    <Text style={[styles.uploadBtnText, { color: '#c4b5fd' }]}>
                      {uploadedVideo ? 'Video Added ✓' : 'Add Crop Video'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {isUploadingMedia && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <ActivityIndicator color="#00ff87" size="small" />
                    <Text style={{ fontSize: 12, color: '#94a3b8', fontFamily: FONT.medium }}>Uploading media...</Text>
                  </View>
                )}

                {uploadedPhotos.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {uploadedPhotos.map((url, idx) => (
                      <Image
                        key={`${url}-${idx}`}
                        source={{ uri: resolveMediaUrl(url) || url }}
                        style={{ width: 72, height: 72, borderRadius: RADIUS.md, marginRight: 8 }}
                      />
                    ))}
                  </ScrollView>
                )}

                <View style={{ marginBottom: 12 }}>
                  <CropRemarksSection
                    remarksText=""
                    audioUri={audioUri}
                    onChangeAudioUri={setAudioUri}
                    cropName={crop?.cropName || 'Crop'}
                  />
                </View>
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={[styles.submitBtn, (submitMedia.isPending || isUploadingMedia) && { opacity: 0.6 }]}
                  disabled={submitMedia.isPending || isUploadingMedia}
                  onPress={handleSendToDoctor}
                >
                  {submitMedia.isPending ? (
                    <ActivityIndicator color="#052e16" size="small" />
                  ) : (
                    <Text style={styles.submitText}>Send Request to Doctor</Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#0f172a',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontFamily: FONT.bold,
    color: '#f8fafc',
  },
  subtitle: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  selectedCropCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
    borderRadius: RADIUS.lg,
    padding: 10,
    marginBottom: 12,
  },
  selectedCropIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0, 255, 135, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCropLabel: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: '#00ff87',
    letterSpacing: 0.8,
  },
  selectedCropName: {
    fontSize: 14,
    fontFamily: FONT.bold,
    color: '#f8fafc',
    marginTop: 1,
  },
  selectedCropMeta: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 1,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 14,
  },
  infoText: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: FONT.medium,
    color: '#bae6fd',
    lineHeight: 16,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(0, 255, 135, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 135, 0.3)',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 14,
  },
  successText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#dcfce7',
    lineHeight: 17,
  },
  uploadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  uploadBtnText: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#38bdf8',
  },
  label: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 12,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginBottom: 12,
  },
  doctorCard: {
    width: 138,
    padding: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    alignItems: 'center',
    marginRight: 10,
  },
  doctorCardActive: {
    borderColor: '#00ff87',
    backgroundColor: 'rgba(0, 255, 135, 0.08)',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginBottom: 6,
  },
  docName: {
    fontSize: 12,
    fontFamily: FONT.bold,
    color: '#f8fafc',
  },
  docSpec: {
    fontSize: 10.5,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  feePill: {
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(0, 255, 135, 0.14)',
  },
  feeText: {
    fontSize: 11,
    fontFamily: FONT.bold,
    color: '#00ff87',
  },
  input: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontFamily: FONT.medium,
    color: '#f8fafc',
    marginBottom: 12,
  },
  walletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#1e293b',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 8,
  },
  walletTitle: {
    fontSize: 12.5,
    fontFamily: FONT.bold,
    color: '#f8fafc',
  },
  walletSub: {
    fontSize: 11,
    fontFamily: FONT.medium,
    color: '#94a3b8',
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  cancelText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#cbd5e1',
  },
  submitBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: '#00ff87',
  },
  submitText: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#052e16',
  },
});
