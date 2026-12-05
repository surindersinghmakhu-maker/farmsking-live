import React, { useState, useMemo, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import { useQueryClient } from '@tanstack/react-query';
import { downloadFileToDevice } from '@/src/utils/shareOrDownload';
import { useCrops, RegisteredCropField, CropActivityType } from '@/src/store/crops-context';
import { useAuth } from '@/src/store/auth-context';
import { useCropFullActivities, useRateCropAdvisor } from '@/src/hooks/useCrops';
import { useCreateSchedule, useDeleteSchedule } from '@/src/hooks/useCropActivitySchedules';
import { CropFullActivityItem } from '@/src/api/crops.api';
import { ActivityType } from '@/src/types/api';
import { FONT } from '@/constants/theme';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { showAppToast } from '@/src/components/GlobalToastHost';

interface CropActivitiesModalProps {
  visible: boolean;
  crop: RegisteredCropField | null;
  onClose: () => void;
  onOpenMediaModal?: () => void;
  isAdvisorView?: boolean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EST_COST_PREFIX = 'EST_RS:';
const PAGE_SIZE = 6;

function toDateInputString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateInputToDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (match) {
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

function formatShortDate(isoOrStr: string): string {
  const d = new Date(isoOrStr);
  if (Number.isNaN(d.getTime())) return isoOrStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function inferBackendTypeFromWorkName(workName: string): ActivityType {
  const t = workName.toLowerCase();
  if (t.includes('spray') || t.includes('fungicide') || t.includes('pesticide') || t.includes('neem')) {
    return 'SPRAY';
  }
  if (t.includes('water') || t.includes('irrigat') || t.includes('canal') || t.includes('tubewell') || t.includes('drip')) {
    return 'IRRIGATION';
  }
  if (t.includes('fertil') || t.includes('urea') || t.includes('dap') || t.includes('zinc') || t.includes('potash')) {
    return 'FERTILIZER';
  }
  if (t.includes('harvest') || t.includes('picking') || t.includes('yield')) {
    return 'HARVEST';
  }
  return 'OTHER';
}

function parseEstimatedExpense(notes?: string | null): { estExpense?: number; cleanNotes?: string } {
  if (!notes) return {};
  const trimmed = notes.trim();
  if (trimmed.startsWith(EST_COST_PREFIX)) {
    const numStr = trimmed.slice(EST_COST_PREFIX.length).trim();
    const num = Number(numStr);
    if (!Number.isNaN(num) && num > 0) {
      return { estExpense: num };
    }
    return {};
  }
  return { cleanNotes: trimmed };
}

interface UnifiedActivityItem {
  id: string;
  kind: CropFullActivityItem['kind'];
  sourceLabel: string;
  title: string;
  details?: string;
  amount?: number;
  estExpense?: number;
  dateLabel: string;
  sortTime: number;
  backendScheduleId?: string;
  canDelete?: boolean;
}

function escapeHtml(raw?: string | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getKindVisual(kind: CropFullActivityItem['kind'], isDark: boolean) {
  switch (kind) {
    case 'SALE':
      return { color: '#10b981', bg: isDark ? 'rgba(16, 185, 129, 0.16)' : '#dcfce7', prefix: 'Sale +₹' };
    case 'EXPENSE':
      return { color: '#f97316', bg: isDark ? 'rgba(249, 115, 22, 0.16)' : '#ffedd5', prefix: 'Expense ₹' };
    case 'LABOUR':
      return { color: '#a855f7', bg: isDark ? 'rgba(168, 85, 247, 0.18)' : '#f3e8ff', prefix: 'Labour ₹' };
    case 'DOCTOR':
      return { color: '#0284c7', bg: isDark ? 'rgba(2, 132, 199, 0.18)' : '#e0f2fe', prefix: '' };
    case 'DOCTOR_DOSE_APPLIED':
      return { color: '#14b8a6', bg: isDark ? 'rgba(20, 184, 166, 0.18)' : '#ccfbf1', prefix: '' };
    case 'SPRAY':
      return { color: '#eab308', bg: isDark ? 'rgba(234, 179, 8, 0.18)' : '#fef9c3', prefix: '' };
    case 'IRRIGATION':
      return { color: '#38bdf8', bg: isDark ? 'rgba(56, 189, 248, 0.18)' : '#e0f2fe', prefix: '' };
    case 'FERTILIZER':
      return { color: '#22c55e', bg: isDark ? 'rgba(34, 197, 94, 0.18)' : '#dcfce7', prefix: '' };
    case 'HARVEST':
      return { color: '#8b5cf6', bg: isDark ? 'rgba(139, 92, 246, 0.18)' : '#ede9fe', prefix: '' };
    case 'LIFECYCLE':
      return { color: '#64748b', bg: isDark ? 'rgba(100, 116, 139, 0.2)' : '#e2e8f0', prefix: '' };
    default:
      return { color: '#38bdf8', bg: isDark ? 'rgba(56, 189, 248, 0.14)' : '#e0f2fe', prefix: 'Est. ₹' };
  }
}

export const CropActivitiesModal: React.FC<CropActivitiesModalProps> = ({
  visible,
  crop,
  onClose,
  onOpenMediaModal,
  isAdvisorView = false,
}) => {
  const { isDark } = useExecutiveTheme();
  const { height: windowHeight } = useWindowDimensions();
  const queryClient = useQueryClient();

  const cardBg = isDark ? '#0b1322' : '#ffffff';
  const innerBg = isDark ? '#111c30' : '#f8fafc';
  const cardBorder = isDark ? 'rgba(56, 189, 248, 0.22)' : '#cbd5e1';
  const textColor = isDark ? '#ffffff' : '#0f172a';
  const subTextColor = isDark ? '#94a3b8' : '#64748b';

  const { user } = useAuth();
  const { cropActivitiesMap, salesRecords, addCropActivity } = useCrops();

  const userRoleStr = user?.role as string | undefined;
  const isAdvisor = Boolean(
    isAdvisorView ||
      userRoleStr === 'ADVISOR' ||
      userRoleStr === 'FARM_ADVISOR' ||
      userRoleStr === 'GARDEN_ADVISOR' ||
      userRoleStr === 'SUPERVISOR' ||
      (user as any)?.advisorType,
  );

  const isUuidCrop = Boolean(crop?.id && UUID_REGEX.test(crop.id));

  // Full aggregated backend crop activities feed (Sales, Expenses, Labour, Doctor Hire/Accept, Applied Doses, Self Logs)
  const fullActivitiesQuery = useCropFullActivities(crop?.id, visible && isUuidCrop);
  const createScheduleMut = useCreateSchedule();
  const deleteScheduleMut = useDeleteSchedule();

  // + Log Two-Step Entry State:
  // Step 0: Closed
  // Step 1: Enter "Name of Work" + click "Add"
  // Step 2: Enter "Activity Details" + "Date" + "Estimated Expense (Rs)" + click "Save Activity"
  const [logStep, setLogStep] = useState<0 | 1 | 2>(0);
  const [workName, setWorkName] = useState('');
  const [workDetails, setWorkDetails] = useState('');
  const [estExpenseText, setEstExpenseText] = useState('');
  const [workDateStr, setWorkDateStr] = useState(() => toDateInputString(new Date()));
  const [currentPage, setCurrentPage] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Doctor Rating State
  const rateAdvisorMutation = useRateCropAdvisor();
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [doctorRatingVal, setDoctorRatingVal] = useState(5);
  const [doctorFeedbackVal, setDoctorFeedbackVal] = useState('');

  const assignedDoc = (crop as any)?.assignedAdvisor || null;

  useEffect(() => {
    if (visible) {
      setLogStep(0);
      setWorkName('');
      setWorkDetails('');
      setEstExpenseText('');
      setWorkDateStr(toDateInputString(new Date()));
      setCurrentPage(1);
    }
  }, [visible]);

  // Merge Backend Full Crop Activities + any local/offline Sales & Activities (deduplicated)
  const unifiedActivities = useMemo<UnifiedActivityItem[]>(() => {
    if (!crop) return [];
    const items: UnifiedActivityItem[] = [];
    const seenKeys = new Set<string>();

    // 1. Backend Full Crop Activities Feed (Lifecycle + Doctor Hire/Accept + Sales + SaleBills + Expenses + Labour + Farmer Logs + Applied Doctor Doses)
    for (const row of fullActivitiesQuery.data || []) {
      const dateStr = formatShortDate(row.date);
      seenKeys.add(`${row.title.trim().toLowerCase()}|${dateStr}`);
      if (row.kind === 'SALE' && row.amount) {
        seenKeys.add(`sale|${Math.round(row.amount)}`);
      }
      items.push({
        id: row.id,
        kind: row.kind,
        sourceLabel: row.sourceLabel,
        title: row.title,
        details: row.details,
        amount: row.amount,
        estExpense: row.estExpense,
        dateLabel: dateStr,
        sortTime: new Date(row.date).getTime() || Date.now(),
        backendScheduleId: row.backendScheduleId,
        canDelete: row.canDelete,
      });
    }

    // 2. Local / Offline Sales matching this crop (Privacy-safe: Date & Qty only, no buyer/amount)
    const cropSalesLocal = (salesRecords || []).filter(
      (s) =>
        s.cropId === crop.id ||
        ((crop as any).cropId && s.cropId === (crop as any).cropId) ||
        (s.cropName && crop.cropName && s.cropName.toLowerCase() === crop.cropName.toLowerCase()),
    );
    for (const s of cropSalesLocal) {
      const rawDate = s.saleDate || s.createdAt || new Date().toISOString();
      const dateLabel = s.saleDate || formatShortDate(rawDate);
      const qtyText = s.quantity ? `${s.quantity} ${s.unit || ''}`.trim() : 'Harvest Sold';
      const dedupeKey = `crop sold|${dateLabel}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      const parsedDate = parseDateInputToDate(rawDate);
      items.push({
        id: `local_sale_${s.id}`,
        kind: 'SALE',
        sourceLabel: 'Sale',
        title: 'Crop Sold',
        details: qtyText,
        dateLabel,
        sortTime: parsedDate.getTime() || Date.now(),
      });
    }

    // 3. Local Context Activities (Offline fallback, deduplicated)
    const localList = (cropActivitiesMap[crop.id] || []).filter((a) => a.type !== 'EXPENSE');
    for (const a of localList) {
      const key = `${a.title.trim().toLowerCase()}|${a.date}`;
      if (seenKeys.has(key)) continue;
      const parsedCost = parseEstimatedExpense(a.notes);
      const detailsText = [a.quantity, parsedCost.cleanNotes].filter(Boolean).join(' · ') || undefined;
      items.push({
        id: a.id,
        kind: 'SELF_LOG',
        sourceLabel: 'Self Log',
        title: a.title,
        details: detailsText,
        estExpense: a.cost && a.cost > 0 ? a.cost : parsedCost.estExpense,
        dateLabel: a.date,
        sortTime: parseDateInputToDate(a.date).getTime() || new Date(a.createdAt).getTime() || Date.now(),
      });
    }

    return items.sort((a, b) => b.sortTime - a.sortTime);
  }, [crop, fullActivitiesQuery.data, salesRecords, cropActivitiesMap]);

  const totalPages = Math.max(1, Math.ceil(unifiedActivities.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedActivities = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return unifiedActivities.slice(start, start + PAGE_SIZE);
  }, [unifiedActivities, safePage]);

  // Step 1 -> Step 2: Fill Name of Work & click Add
  const handleProceedToDetails = () => {
    if (!workName.trim()) {
      const msg = 'Please enter the Name of Work first.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else Alert.alert('Required', msg);
      return;
    }
    setLogStep(2);
  };

  // Step 2 -> Save Activity (with Details + Date + Optional Estimated Expense in Rs)
  const handleSaveEntry = async () => {
    if (!crop || isSaving) return;
    const cleanTitle = workName.trim();
    if (!cleanTitle) {
      setLogStep(1);
      return;
    }

    const numericEst = Number(estExpenseText.replace(/[^0-9.]/g, ''));
    const validEst = !Number.isNaN(numericEst) && numericEst > 0 ? Math.round(numericEst) : undefined;
    const cleanDetails = workDetails.trim() || undefined;
    const chosenDate = parseDateInputToDate(workDateStr);
    const dateStr = formatShortDate(chosenDate.toISOString());

    setIsSaving(true);
    try {
      if (isUuidCrop) {
        await createScheduleMut.mutateAsync({
          cropCycleId: crop.id,
          activityType: inferBackendTypeFromWorkName(cleanTitle),
          title: cleanTitle,
          description: cleanDetails,
          scheduledDate: chosenDate.toISOString(),
          notes: validEst ? `${EST_COST_PREFIX}${validEst}` : undefined,
          status: 'COMPLETED',
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['crop-activity-schedules', 'crop', crop.id] }),
          queryClient.invalidateQueries({ queryKey: ['crop-full-activities', crop.id] }),
        ]);
      } else {
        await addCropActivity(crop.id, {
          cropId: crop.id,
          type: inferBackendTypeFromWorkName(cleanTitle) as CropActivityType,
          title: cleanTitle,
          date: dateStr,
          quantity: cleanDetails,
          cost: validEst,
          notes: validEst ? `${EST_COST_PREFIX}${validEst}` : undefined,
        });
      }

      setWorkName('');
      setWorkDetails('');
      setEstExpenseText('');
      setWorkDateStr(toDateInputString(new Date()));
      setCurrentPage(1);
      setLogStep(0);
    } catch {
      await addCropActivity(crop.id, {
        cropId: crop.id,
        type: inferBackendTypeFromWorkName(cleanTitle) as CropActivityType,
        title: cleanTitle,
        date: dateStr,
        quantity: cleanDetails,
        cost: validEst,
        notes: validEst ? `${EST_COST_PREFIX}${validEst}` : undefined,
      });
      setWorkName('');
      setWorkDetails('');
      setEstExpenseText('');
      setWorkDateStr(toDateInputString(new Date()));
      setCurrentPage(1);
      setLogStep(0);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteActivity = (act: UnifiedActivityItem) => {
    if (!act.backendScheduleId) return;
    const doDelete = async () => {
      try {
        await deleteScheduleMut.mutateAsync(act.backendScheduleId!);
        if (crop?.id) {
          await queryClient.invalidateQueries({ queryKey: ['crop-full-activities', crop.id] });
        }
      } catch (err: any) {
        const msg = err?.response?.data?.message || 'Could not remove activity.';
        if (Platform.OS === 'web') showAppToast(msg, 'info');
        else Alert.alert('Notice', msg);
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Remove "${act.title}" from activity log?`)) {
        doDelete();
      }
    } else {
      Alert.alert('Remove Activity', `Remove "${act.title}" from activity log?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  if (!crop) return null;

  const handleDownloadFullPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const farmerDisplay = isAdvisor
        ? (crop?.farmerName || 'Registered Farmer').trim()
        : (user?.name || user?.farmName || crop?.farmerName || 'Registered Farmer').trim();
      const farmDisplay = (!isAdvisor && user?.farmName ? user.farmName : crop.fieldName || 'Main Plot').trim();
      const farmerIdDisplay = (!isAdvisor && user?.kingId ? user.kingId : (crop as any)?.farmerKingId || 'Verified Grower');
      const farmerPhoneDisplay = isAdvisor
        ? (crop.farmerPhone || 'In-App Protected')
        : (user?.mobile || crop.farmerPhone || '—');
      const farmerLocation =
        crop.location ||
        [(!isAdvisor && (user as any)?.village) || '', (!isAdvisor && (user as any)?.district) || '', (!isAdvisor && (user as any)?.state) || '']
          .filter(Boolean)
          .join(', ') ||
        'Punjab, India';
      const cropCode = crop.cropId || (crop.id?.startsWith('CR-') ? crop.id : `CR-${(crop.id || '0000').slice(0, 6).toUpperCase()}`);
      const recordNo = `FK-LAB-${cropCode}`;
      const nowObj = new Date();
      const generatedDate = nowObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const generatedTime = nowObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

      const rowsHtml =
        unifiedActivities.length === 0
          ? '<tr><td colspan="5" style="text-align:center; padding:18px; color:#64748b; vertical-align:top;">No field or agronomy activities recorded for this crop yet.</td></tr>'
          : unifiedActivities
              .map((act, idx) => {
                const vis = getKindVisual(act.kind, false);
                const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
                return `
                  <tr style="background:${rowBg}; page-break-inside:avoid;">
                    <td style="width:5%; text-align:center; font-family:ui-monospace,Consolas,monospace; color:#64748b; font-size:9.5px; font-weight:700;">${String(idx + 1).padStart(2, '0')}</td>
                    <td style="width:15%; white-space:nowrap; font-family:ui-monospace,Consolas,monospace; color:#334155; font-size:9.5px; font-weight:600;">${escapeHtml(act.dateLabel)}</td>
                    <td style="width:30%; font-size:10.5px; font-weight:700; color:#0f172a; line-height:1.35;">${escapeHtml(act.title)}</td>
                    <td style="width:35%; font-size:10px; color:#334155; line-height:1.4;">${act.details ? escapeHtml(act.details) : '—'}</td>
                    <td style="width:15%;"><span style="display:inline-block; padding:2px 7px; border-radius:4px; font-size:8.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.4px; background:${vis.bg}; color:${vis.color}; border:1px solid ${vis.color}33;">${escapeHtml(act.sourceLabel)}</span></td>
                  </tr>
                `;
              })
              .join('');

      const html = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>FARMSKING - ${escapeHtml(crop.cropName)} Crop Monitoring Lab Report</title>
            <style>
              @page {
                size: A4 portrait;
                margin: 12mm 14mm;
              }
              * {
                box-sizing: border-box;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                width: 100% !important;
                height: auto !important;
                display: block !important;
                vertical-align: top !important;
                font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
                color: #0f172a;
                background: #ffffff;
                font-size: 10.5px;
                line-height: 1.4;
              }
              .lab-page {
                width: 100%;
                display: block;
                vertical-align: top;
              }
              /* 1. FARMSKING LAB MASTHEAD */
              .masthead {
                background: linear-gradient(135deg, #062817 0%, #0b3b24 45%, #0f172a 100%);
                color: #ffffff;
                border-radius: 8px;
                padding: 14px 16px;
                margin-bottom: 10px;
                border-bottom: 3px solid #10b981;
                page-break-inside: avoid;
              }
              .masthead-top {
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                gap: 12px;
              }
              .brand-row {
                display: flex;
                align-items: center;
                gap: 10px;
              }
              .brand-mark {
                width: 34px;
                height: 34px;
                border-radius: 7px;
                background: #10b981;
                color: #042f1a;
                font-weight: 900;
                font-size: 16px;
                display: flex;
                align-items: center;
                justify-content: center;
                letter-spacing: 0.5px;
              }
              .brand-title {
                font-size: 20px;
                font-weight: 900;
                letter-spacing: 1.2px;
                color: #ffffff;
                line-height: 1.1;
              }
              .brand-tagline {
                font-size: 9.5px;
                font-weight: 700;
                color: #6ee7b7;
                letter-spacing: 0.9px;
                text-transform: uppercase;
                margin-top: 2px;
              }
              .doc-badge-box {
                text-align: right;
              }
              .iso-pill {
                display: inline-block;
                background: rgba(16, 185, 129, 0.2);
                border: 1px solid #34d399;
                color: #a7f3d0;
                font-size: 8.5px;
                font-weight: 800;
                letter-spacing: 0.7px;
                padding: 2px 8px;
                border-radius: 99px;
                text-transform: uppercase;
              }
              .doc-ref {
                font-family: ui-monospace, Consolas, monospace;
                font-size: 9.5px;
                color: #cbd5e1;
                margin-top: 4px;
                font-weight: 700;
              }
              .corp-strip {
                margin-top: 8px;
                padding-top: 6px;
                border-top: 1px solid rgba(255, 255, 255, 0.16);
                display: flex;
                justify-content: space-between;
                font-size: 8.5px;
                color: #cbd5e1;
                letter-spacing: 0.2px;
              }

              /* 2. FARMER & CROP SPECIMEN DOSSIER GRID */
              .dossier-wrap {
                display: table;
                width: 100%;
                border-collapse: separate;
                border-spacing: 8px 0;
                margin: 0 -8px 10px -8px;
                page-break-inside: avoid;
              }
              .dossier-card {
                display: table-cell;
                width: 50%;
                vertical-align: top;
                background: #f8fafc;
                border: 1px solid #cbd5e1;
                border-top: 2.5px solid #0f172a;
                border-radius: 6px;
                padding: 8px 10px;
              }
              .dossier-heading {
                font-size: 8.5px;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.7px;
                color: #15803d;
                border-bottom: 1px solid #e2e8f0;
                padding-bottom: 4px;
                margin-bottom: 6px;
              }
              .kv-table {
                width: 100%;
                border-collapse: collapse;
              }
              .kv-table td {
                padding: 2.5px 0;
                vertical-align: top !important;
                border: none !important;
                font-size: 9.5px;
              }
              .kv-label {
                width: 38%;
                color: #64748b;
                font-weight: 600;
              }
              .kv-val {
                width: 62%;
                color: #0f172a;
                font-weight: 700;
              }

              /* 3. TOP-ALIGNED LAB MONITORING TABLE */
              .section-bar {
                display: flex;
                justify-content: space-between;
                align-items: center;
                background: #ecfdf5;
                border: 1px solid #a7f3d0;
                border-left: 4px solid #16a34a;
                padding: 6px 10px;
                border-radius: 4px;
                margin-bottom: 6px;
                page-break-inside: avoid;
              }
              .section-bar-title {
                font-size: 10.5px;
                font-weight: 800;
                color: #064e3b;
                letter-spacing: 0.5px;
                text-transform: uppercase;
              }
              .section-bar-meta {
                font-size: 9px;
                font-weight: 700;
                color: #047857;
                font-family: ui-monospace, Consolas, monospace;
              }
              table.log-table {
                width: 100%;
                border-collapse: collapse;
                border: 1px solid #cbd5e1;
                table-layout: fixed;
                vertical-align: top !important;
                margin: 0 !important;
              }
              table.log-table thead {
                display: table-header-group;
              }
              table.log-table tr {
                page-break-inside: avoid;
                vertical-align: top !important;
              }
              table.log-table th {
                background: #0f172a;
                color: #ffffff;
                font-size: 8.5px;
                font-weight: 800;
                padding: 7px 6px;
                text-align: left;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                vertical-align: top !important;
                border-right: 1px solid #1e293b;
              }
              table.log-table td {
                padding: 6.5px 6px;
                border-bottom: 1px solid #e2e8f0;
                border-right: 1px solid #f1f5f9;
                vertical-align: top !important;
                text-align: left;
                word-wrap: break-word;
              }
              .lab-footer {
                margin-top: 12px;
                border-top: 1.5px solid #cbd5e1;
                padding-top: 8px;
                display: flex;
                justify-content: space-between;
                align-items: flex-end;
                gap: 12px;
                font-size: 8.5px;
                color: #475569;
                page-break-inside: avoid;
              }
              .seal-box {
                text-align: right;
                border: 1px dashed #16a34a;
                background: #f0fdf4;
                padding: 4px 10px;
                border-radius: 4px;
              }
              .seal-title {
                font-size: 8.5px;
                font-weight: 800;
                color: #15803d;
                letter-spacing: 0.4px;
              }
              .seal-sub {
                font-size: 7.5px;
                color: #475569;
              }
            </style>
          </head>
          <body>
            <div class="lab-page">
              <!-- FARMSKING LABORATORY MASTHEAD -->
              <div class="masthead">
                <div class="masthead-top">
                  <div class="brand-row">
                    <div class="brand-mark">FK</div>
                    <div>
                      <div class="brand-title">FARMSKING</div>
                      <div class="brand-tagline">Crop Monitoring &amp; Precision Agronomy Record</div>
                    </div>
                  </div>
                  <div class="doc-badge-box">
                    <span class="iso-pill">ISO 9001:2015 · Certified Digital Log</span>
                    <div class="doc-ref">REF NO: ${escapeHtml(recordNo)}</div>
                    <div class="doc-ref">DATE: ${escapeHtml(generatedDate)} · ${escapeHtml(generatedTime)}</div>
                  </div>
                </div>
                <div class="corp-strip">
                  <span>FARMSKING TECHNOLOGIES PRIVATE LIMITED · CIN: U62013PB2026PTC070389 · PAN: AAHCF3566C</span>
                  <span>OFFICIAL APP GENERATED RECORD</span>
                </div>
              </div>

              <!-- FARMER BASIC DETAILS & CROP IDENTIFICATION -->
              <div class="dossier-wrap">
                <div class="dossier-card">
                  <div class="dossier-heading">Farmer Basic Details</div>
                  <table class="kv-table">
                    <tr><td class="kv-label">Farmer Name:</td><td class="kv-val">${escapeHtml(farmerDisplay)}</td></tr>
                    <tr><td class="kv-label">Farmer ID:</td><td class="kv-val">${escapeHtml(farmerIdDisplay)}</td></tr>
                    <tr><td class="kv-label">Contact:</td><td class="kv-val">${escapeHtml(farmerPhoneDisplay)}</td></tr>
                    <tr><td class="kv-label">Farm / Location:</td><td class="kv-val">${escapeHtml(farmDisplay)} · ${escapeHtml(farmerLocation)}</td></tr>
                  </table>
                </div>
                <div class="dossier-card">
                  <div class="dossier-heading">Crop Monitoring Dossier</div>
                  <table class="kv-table">
                    <tr><td class="kv-label">Crop / Variety:</td><td class="kv-val">${escapeHtml(crop.cropName)}${crop.variety ? ` (${escapeHtml(crop.variety)})` : ''}</td></tr>
                    <tr><td class="kv-label">Crop ID / Plot:</td><td class="kv-val">${escapeHtml(cropCode)} · ${escapeHtml(crop.fieldName || 'Main Plot')}${crop.area ? ` (${escapeHtml(crop.area)})` : ''}</td></tr>
                    <tr><td class="kv-label">Sowing / Stage:</td><td class="kv-val">${escapeHtml(crop.sowingDate || '—')} · ${escapeHtml(crop.stage || 'ACTIVE')}</td></tr>
                    <tr><td class="kv-label">Total Records:</td><td class="kv-val">${unifiedActivities.length} Verified Entries</td></tr>
                  </table>
                </div>
              </div>

              <!-- TOP-ALIGNED ACTIVITIES LOG TABLE -->
              <div class="section-bar">
                <span class="section-bar-title">Crop Monitoring Activities Log (Latest Entries First)</span>
                <span class="section-bar-meta">PROTOCOL: ICAR-ALIGNED FIELD LEDGER</span>
              </div>

              <table class="log-table">
                <thead>
                  <tr>
                    <th style="width:5%; text-align:center;">#</th>
                    <th style="width:15%;">Date</th>
                    <th style="width:30%;">Activity / Work</th>
                    <th style="width:35%;">Qty / Dosage &amp; Details</th>
                    <th style="width:15%;">Category</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                </tbody>
              </table>

              <div class="lab-footer">
                <div>
                  <strong>FarmsKing Digital Agronomy Verification:</strong><br/>
                  Regd. Office: C/o Baldev Singh, Village Booh, Kapurthala - 144601, Punjab · ISO 27001 Data Security.<br/>
                  Computer-generated laboratory-grade field log prepared via FarmsKing Mobile &amp; Web Platform.
                </div>
                <div class="seal-box">
                  <div class="seal-title">VERIFIED BY FARMSKING</div>
                  <div class="seal-sub">Authentic App-Generated Crop Dossier</div>
                </div>
              </div>
            </div>
          </body>
        </html>
      `;

      const safeCropName = (crop.cropName || 'Crop').replace(/[^a-zA-Z0-9]+/g, '_');
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await downloadFileToDevice(uri, `FarmsKing_${safeCropName}_Activities.pdf`, 'application/pdf');
      }
    } catch (err) {
      console.error('Crop activity PDF export failed:', err);
      const msg = 'Could not generate activities PDF. Please try again.';
      if (Platform.OS === 'web') showAppToast(msg, 'info');
      else Alert.alert('Download Failed', msg);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { backgroundColor: cardBg, borderColor: cardBorder, maxHeight: Math.round(windowHeight * 0.9) },
          ]}
        >
          {/* COMPACT HEADER WITH TOP + LOG BUTTON */}
          <View
            style={[
              styles.header,
              {
                borderBottomColor: isDark ? 'rgba(56, 189, 248, 0.18)' : '#e2e8f0',
                backgroundColor: isDark ? '#0f172a' : '#f8fafc',
              },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#dcfce7',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="clipboard-outline" size={15} color={isDark ? '#34d399' : '#15803d'} />
                </View>
                <Text style={[styles.headerTitle, { color: textColor, flexShrink: 1 }]} numberOfLines={1}>
                  {isAdvisor ? 'Crop Monitoring' : 'Crop Activities Log'}
                </Text>
              </View>
              <Text style={[styles.headerSubtitle, { color: subTextColor }]} numberOfLines={1}>
                🌾 {crop.cropName} · 📍 {crop.fieldName}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: logStep === 0 ? '#0284c7' : isDark ? '#1e293b' : '#475569',
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 20,
                }}
                activeOpacity={0.85}
                onPress={() => {
                  setLogStep((prev) => (prev === 0 ? 1 : 0));
                }}
              >
                <Ionicons name={logStep === 0 ? 'add' : 'close'} size={14} color="#ffffff" />
                <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                  {logStep === 0 ? 'Log' : 'Cancel'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.closeBtn,
                  { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0', borderRadius: 20 },
                ]}
                onPress={onClose}
                activeOpacity={0.75}
              >
                <Ionicons name="close" size={18} color={textColor} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={{ maxHeight: Math.round(windowHeight * 0.76) }}
            contentContainerStyle={{ padding: 12, paddingBottom: 24, gap: 10 }}
            keyboardShouldPersistTaps="handled"
          >
            {/* STEP 1 & STEP 2 COMPACT ENTRY BOX */}
            {logStep === 1 && (
              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: innerBg,
                    borderColor: isDark ? 'rgba(56, 189, 248, 0.4)' : '#38bdf8',
                  },
                ]}
              >
                <Text style={[styles.formLabel, { color: textColor }]}>Name of Work</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TextInput
                    style={[
                      styles.input,
                      { flex: 1, color: textColor, borderColor: cardBorder, backgroundColor: cardBg },
                    ]}
                    placeholder="e.g. Self Weeding, Half Spray, Watering, Pruning..."
                    placeholderTextColor={subTextColor}
                    value={workName}
                    onChangeText={setWorkName}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={handleProceedToDetails}
                  />
                  <TouchableOpacity
                    style={styles.inlineAddBtn}
                    activeOpacity={0.85}
                    onPress={handleProceedToDetails}
                  >
                    <Text style={styles.inlineAddBtnText}>Add</Text>
                    <Ionicons name="arrow-forward" size={13} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {logStep === 2 && (
              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: innerBg,
                    borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#10b981',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="checkmark-circle" size={16} color="#10b981" />
                    <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: textColor }} numberOfLines={1}>
                      {workName}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setLogStep(1)}>
                    <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: '#38bdf8' }}>Edit Name</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={[styles.formLabel, { color: subTextColor }]}>Activity Details</Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        color: textColor,
                        borderColor: cardBorder,
                        backgroundColor: cardBg,
                        minHeight: 62,
                        textAlignVertical: 'top',
                      },
                    ]}
                    placeholder="Write details (e.g. Used half bottle spray, half left / Done without labour / 3 hrs watering)..."
                    placeholderTextColor={subTextColor}
                    value={workDetails}
                    onChangeText={setWorkDetails}
                    multiline
                    autoFocus
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 145, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={[styles.formLabel, { color: subTextColor }]}>Date</Text>
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        <TouchableOpacity
                          onPress={() => setWorkDateStr(toDateInputString(new Date()))}
                          style={{
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 6,
                            backgroundColor:
                              workDateStr === toDateInputString(new Date())
                                ? '#0284c7'
                                : isDark
                                  ? 'rgba(255,255,255,0.08)'
                                  : '#e2e8f0',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9.5,
                              fontFamily: FONT.bold,
                              color: workDateStr === toDateInputString(new Date()) ? '#ffffff' : subTextColor,
                            }}
                          >
                            Today
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            const y = new Date();
                            y.setDate(y.getDate() - 1);
                            setWorkDateStr(toDateInputString(y));
                          }}
                          style={{
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 6,
                            backgroundColor: (() => {
                              const y = new Date();
                              y.setDate(y.getDate() - 1);
                              return workDateStr === toDateInputString(y)
                                ? '#0284c7'
                                : isDark
                                  ? 'rgba(255,255,255,0.08)'
                                  : '#e2e8f0';
                            })(),
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9.5,
                              fontFamily: FONT.bold,
                              color: (() => {
                                const y = new Date();
                                y.setDate(y.getDate() - 1);
                                return workDateStr === toDateInputString(y) ? '#ffffff' : subTextColor;
                              })(),
                            }}
                          >
                            Yesterday
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    <TextInput
                      style={[
                        styles.input,
                        { color: textColor, borderColor: cardBorder, backgroundColor: cardBg },
                      ]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={subTextColor}
                      value={workDateStr}
                      onChangeText={setWorkDateStr}
                    />
                  </View>

                  <View style={{ flex: 1, minWidth: 145, gap: 4 }}>
                    <Text style={[styles.formLabel, { color: subTextColor }]}>Estimated Expense (₹)</Text>
                    <View style={[styles.rupeeInputWrap, { borderColor: cardBorder, backgroundColor: cardBg }]}>
                      <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#10b981' }}>₹</Text>
                      <TextInput
                        style={{ flex: 1, color: textColor, fontSize: 12, fontFamily: FONT.semiBold, paddingVertical: 7 }}
                        placeholder="Optional (e.g. 500)"
                        placeholderTextColor={subTextColor}
                        value={estExpenseText}
                        onChangeText={setEstExpenseText}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                </View>

                <Text style={{ fontSize: 10, fontFamily: FONT.regular, color: subTextColor }}>
                  Est. expense stays in this crop activity tally (separate from Accounts Expense ledger).
                </Text>

                <TouchableOpacity
                  style={[styles.saveBtn, { opacity: isSaving ? 0.7 : 1 }]}
                  activeOpacity={0.85}
                  disabled={isSaving}
                  onPress={handleSaveEntry}
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.saveBtnText}>Save Activity</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* MAIN CONTENT */}
            {fullActivitiesQuery.isLoading && unifiedActivities.length === 0 ? (
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <ActivityIndicator size="small" color="#38bdf8" />
              </View>
            ) : unifiedActivities.length === 0 ? (
              <View style={[styles.emptyBox, { backgroundColor: innerBg, borderColor: cardBorder }]}>
                <Ionicons name="clipboard-outline" size={26} color={subTextColor} />
                <Text style={[styles.emptyText, { color: textColor, fontFamily: FONT.bold }]}>
                  No crop activities logged yet
                </Text>
                <Text style={[styles.emptyText, { color: subTextColor }]}>
                  Tap &quot;+ Log&quot; above to add self cleaning, sprays, watering, pruning, or grafting.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {/* COMPACT PRIVACY-SAFE TABLE (Date | Activity | Qty / Details) */}
                <View
                  style={{
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: cardBorder,
                    overflow: 'hidden',
                    backgroundColor: innerBg,
                  }}
                >
                  {/* Table Header */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: isDark ? '#0f172a' : '#1e293b',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderBottomWidth: 1,
                      borderBottomColor: cardBorder,
                      gap: 8,
                    }}
                  >
                    <Text style={{ width: 78, fontSize: 10, fontFamily: FONT.bold, color: '#94a3b8' }}>
                      DATE
                    </Text>
                    <Text style={{ flex: 1.2, fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }}>
                      ACTIVITY
                    </Text>
                    <Text style={{ flex: 1, fontSize: 10, fontFamily: FONT.bold, color: '#38bdf8' }}>
                      QTY / DETAILS
                    </Text>
                  </View>

                  {/* Table Rows */}
                  {paginatedActivities.map((act, idx) => {
                    const vis = getKindVisual(act.kind, isDark);
                    const rowBg = isDark
                      ? idx % 2 === 0
                        ? '#111c30'
                        : '#0d1627'
                      : idx % 2 === 0
                        ? '#ffffff'
                        : '#f8fafc';

                    return (
                      <View
                        key={act.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-start',
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          backgroundColor: rowBg,
                          borderBottomWidth: idx === paginatedActivities.length - 1 ? 0 : 1,
                          borderBottomColor: isDark ? 'rgba(148, 163, 184, 0.12)' : '#e2e8f0',
                          borderLeftWidth: 3,
                          borderLeftColor: vis.color,
                          gap: 8,
                        }}
                      >
                        {/* Date */}
                        <Text
                          style={{
                            width: 78,
                            fontSize: 10.5,
                            fontFamily: FONT.medium,
                            color: subTextColor,
                          }}
                          numberOfLines={1}
                        >
                          {act.dateLabel}
                        </Text>

                        {/* Activity + Source Pill */}
                        <View style={{ flex: 1.2, minWidth: 0, gap: 2 }}>
                          <Text
                            style={{ fontSize: 11.5, fontFamily: FONT.bold, color: textColor }}
                            numberOfLines={2}
                          >
                            {act.title}
                          </Text>
                          <View
                            style={{
                              alignSelf: 'flex-start',
                              backgroundColor: vis.bg,
                              paddingHorizontal: 5,
                              paddingVertical: 1,
                              borderRadius: 4,
                            }}
                          >
                            <Text style={{ fontSize: 8.5, fontFamily: FONT.bold, color: vis.color }}>
                              {act.sourceLabel}
                            </Text>
                          </View>
                        </View>

                        {/* Qty / Details + Delete (only Self Log) */}
                        <View
                          style={{
                            flex: 1,
                            minWidth: 0,
                            flexDirection: 'row',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            gap: 4,
                          }}
                        >
                          <Text
                            style={{
                              flex: 1,
                              fontSize: 11,
                              fontFamily: FONT.regular,
                              color: isDark ? '#cbd5e1' : '#334155',
                            }}
                            numberOfLines={3}
                          >
                            {act.details || '—'}
                          </Text>

                          {act.canDelete && (
                            <TouchableOpacity
                              onPress={() => handleDeleteActivity(act)}
                              style={{ padding: 3 }}
                              activeOpacity={0.7}
                            >
                              <Ionicons name="trash-outline" size={13} color="#ef4444" />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* PREMIUM PAGE X OF Y PAGINATION BAR */}
                {totalPages > 1 && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: cardBorder,
                      backgroundColor: isDark ? '#0f172a' : '#f1f5f9',
                      marginTop: 2,
                    }}
                  >
                    <TouchableOpacity
                      disabled={safePage <= 1}
                      activeOpacity={0.8}
                      onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                        backgroundColor: safePage <= 1 ? 'transparent' : cardBg,
                        borderWidth: 1,
                        borderColor: safePage <= 1 ? 'transparent' : cardBorder,
                        opacity: safePage <= 1 ? 0.4 : 1,
                      }}
                    >
                      <Ionicons name="chevron-back" size={13} color={textColor} />
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: textColor }}>Prev</Text>
                    </TouchableOpacity>

                    <Text style={{ fontSize: 11.5, fontFamily: FONT.extraBold, color: textColor }}>
                      Page {safePage} of {totalPages}
                    </Text>

                    <TouchableOpacity
                      disabled={safePage >= totalPages}
                      activeOpacity={0.8}
                      onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                        backgroundColor: safePage >= totalPages ? 'transparent' : cardBg,
                        borderWidth: 1,
                        borderColor: safePage >= totalPages ? 'transparent' : cardBorder,
                        opacity: safePage >= totalPages ? 0.4 : 1,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: textColor }}>Next</Text>
                      <Ionicons name="chevron-forward" size={13} color={textColor} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </ScrollView>

          {/* BOTTOM BAR: DOWNLOAD FULL A4 PDF */}
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderTopWidth: 1,
              borderTopColor: isDark ? 'rgba(56, 189, 248, 0.18)' : '#e2e8f0',
              backgroundColor: isDark ? '#0f172a' : '#f8fafc',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <Text style={{ fontSize: 11, fontFamily: FONT.medium, color: subTextColor, flex: 1 }} numberOfLines={1}>
              Total {unifiedActivities.length} {unifiedActivities.length === 1 ? 'entry' : 'entries'}
            </Text>

            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#0284c7',
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 10,
                opacity: isExportingPdf ? 0.7 : 1,
              }}
              activeOpacity={0.85}
              disabled={isExportingPdf}
              onPress={handleDownloadFullPdf}
            >
              {isExportingPdf ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Ionicons name="download-outline" size={14} color="#ffffff" />
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>
                    Download PDF
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* DOCTOR RATING MODAL */}
      <Modal visible={showRatingModal} transparent animationType="fade" onRequestClose={() => setShowRatingModal(false)}>
        <View style={styles.ratingOverlay}>
          <View style={[styles.ratingCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 14, fontFamily: FONT.bold, color: textColor }}>
                Rate Doctor Consultation
              </Text>
              <TouchableOpacity onPress={() => setShowRatingModal(false)}>
                <Ionicons name="close" size={20} color={subTextColor} />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 6 }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} activeOpacity={0.7} onPress={() => setDoctorRatingVal(star)}>
                  <Ionicons
                    name={star <= doctorRatingVal ? 'star' : 'star-outline'}
                    size={32}
                    color={star <= doctorRatingVal ? '#eab308' : '#cbd5e1'}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[styles.input, { color: textColor, borderColor: cardBorder, minHeight: 48, textAlignVertical: 'top' }]}
              placeholder="Feedback or crop result (optional)..."
              placeholderTextColor={subTextColor}
              value={doctorFeedbackVal}
              onChangeText={setDoctorFeedbackVal}
              multiline
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: cardBorder }]}
                onPress={() => setShowRatingModal(false)}
              >
                <Text style={{ color: subTextColor, fontSize: 12, fontFamily: FONT.bold }}>Skip</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitRatingBtn, { flex: 1 }]}
                disabled={rateAdvisorMutation.isPending}
                onPress={async () => {
                  if (!crop?.id) return;
                  try {
                    await rateAdvisorMutation.mutateAsync({
                      id: crop.id,
                      rating: doctorRatingVal,
                      feedback: doctorFeedbackVal.trim() || undefined,
                    });
                    setShowRatingModal(false);
                    const msg = `⭐ Thank you! Your ${doctorRatingVal}-star rating for Dr. ${assignedDoc?.name || 'Doctor'} has been submitted.`;
                    if (Platform.OS === 'web') showAppToast(msg, 'info');
                    else Alert.alert('Rating Submitted', msg);
                  } catch {
                    setShowRatingModal(false);
                  }
                }}
              >
                {rateAdvisorMutation.isPending ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={{ color: '#ffffff', fontSize: 12, fontFamily: FONT.bold }}>Submit Rating ⭐</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  card: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.35,
    shadowRadius: 28,
    elevation: 14,
  },
  header: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitle: {
    fontSize: 15,
    fontFamily: FONT.extraBold,
  },
  headerSubtitle: {
    fontSize: 11,
    fontFamily: FONT.medium,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
  },
  formCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.2,
    gap: 8,
  },
  formLabel: {
    fontSize: 11.5,
    fontFamily: FONT.bold,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    fontFamily: FONT.regular,
  },
  inlineAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0284c7',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  inlineAddBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontFamily: FONT.bold,
  },
  rupeeInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  saveBtn: {
    backgroundColor: '#16a34a',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontFamily: FONT.bold,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  tabPillText: {
    fontSize: 11,
    fontFamily: FONT.bold,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  emptyBox: {
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyText: {
    fontSize: 11,
    fontFamily: FONT.regular,
    textAlign: 'center',
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  photoCard: {
    width: 144,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  photoThumb: {
    width: '100%',
    height: '100%',
  },
  photoFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0f172a',
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  photoFooterText: {
    color: '#ffffff',
    fontSize: 9,
    fontFamily: FONT.medium,
  },
  activityCard: {
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
  },
  activityTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
  },
  activityDetails: {
    fontSize: 11.5,
    fontFamily: FONT.regular,
    marginTop: 4,
    lineHeight: 16,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
  },
  ratingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  ratingCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitRatingBtn: {
    backgroundColor: '#16a34a',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
