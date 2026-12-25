import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Platform,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/src/utils/haptics';
import { formatInr } from '@/src/utils/formatInr';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';
import { useLabourWorkers, useLabourWorkEntries, useLabourPayments } from '@/src/hooks/useLabour';
import { useMyCrops } from '@/src/hooks/useCrops';
import { useAuth } from '@/src/store/auth-context';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useExecutiveTheme } from '@/src/store/theme-context';
import { useLanguage } from '@/src/store/language-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import ViewShot, { captureRef } from 'react-native-view-shot';
import {
  A4_ASPECT_RATIO,
  A4_JPG_MAX_ROWS,
  downloadFileToDevice,
  formatMoreEntriesIndicator,
  shareFileToApps,
} from '@/src/utils/shareOrDownload';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export interface CropAnalysisItem {
  cropId?: string;
  cropName: string;
  fieldName?: string;
  fieldCount?: number;
  income: number;
  expense: number;
  net: number;
  isCompleted?: boolean;
}

interface ProfessionalOverviewViewProps {
  totalSalesRevenue: number;
  totalSpent: number;
  overallNet: number;
  totalReceivable: number;
  totalPayable: number;
  salesCount: number;
  expenseCount: number;
  cropAnalysis: CropAnalysisItem[];
  salesRecords?: any[];
  expenses?: any[];
  onNavigateTab: (tab: 'SALES' | 'EXPENSES' | 'LABOUR' | 'ANALYSIS', subTab?: 'RECEIVABLE' | 'PAYABLE') => void;
  onOpenSaleForm: () => void;
  onOpenExpenseForm: () => void;
  onEditSale?: (sale: any) => void;
  onEditExpense?: (expense: any) => void;
  refreshing?: boolean;
  onRefresh?: () => void;
}

export function ProfessionalOverviewView({
  totalSalesRevenue,
  totalSpent,
  overallNet,
  totalReceivable,
  totalPayable,
  salesCount,
  expenseCount,
  cropAnalysis,
  salesRecords = [],
  expenses = [],
  onNavigateTab,
  onOpenSaleForm,
  onOpenExpenseForm,
  onEditSale,
  onEditExpense,
  refreshing = false,
  onRefresh,
}: ProfessionalOverviewViewProps) {
  const isOverallProfit = overallNet >= 0;
  const [selectedCropForStatement, setSelectedCropForStatement] = useState<{ cropId?: string; cropName: string; fieldName?: string } | null>(null);
  const [completedCropsExpanded, setCompletedCropsExpanded] = useState(false);

  // Profit margin percentage
  const profitMarginPercent = useMemo(() => {
    if (totalSalesRevenue <= 0) return 0;
    const margin = (overallNet / totalSalesRevenue) * 100;
    return Math.max(0, Math.min(100, Math.round(margin)));
  }, [overallNet, totalSalesRevenue]);

  const activeCropRows = useMemo(() => cropAnalysis.filter((c) => !c.isCompleted), [cropAnalysis]);
  const completedCropRows = useMemo(() => cropAnalysis.filter((c) => Boolean(c.isCompleted)), [cropAnalysis]);

  const { colors, isDark } = useExecutiveTheme();
  const { t } = useLanguage();
  const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);

  const renderCropPerformanceSection = (
    title: string,
    countText: string,
    rows: CropAnalysisItem[],
    emptyTitle: string,
    emptySub: string,
    collapsible?: { isExpanded: boolean; onToggle: () => void },
  ) => {
    const isExpanded = collapsible ? collapsible.isExpanded : true;
    return (
      <View style={{ gap: 6 }}>
        {collapsible ? (
          <TouchableOpacity
            onPress={collapsible.onToggle}
            activeOpacity={0.75}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 2,
              minHeight: 40,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 10,
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
            }}
          >
            <Text style={[styles.sectionTitle, isDark && { color: '#ffffff' }]}>{title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.sectionSubTitle, isDark && { color: colors.textMuted }]}>{countText}</Text>
              <Ionicons
                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={isDark ? colors.textMuted : '#475569'}
              />
            </View>
          </TouchableOpacity>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
            <Text style={[styles.sectionTitle, isDark && { color: '#ffffff' }]}>{title}</Text>
            <Text style={[styles.sectionSubTitle, isDark && { color: colors.textMuted }]}>{countText}</Text>
          </View>
        )}

        {isExpanded && (rows.length === 0 ? (
        <View style={[styles.emptyCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
          <Ionicons name="leaf-outline" size={24} color={isDark ? '#64748b' : '#cbd5e1'} />
          <Text style={[styles.emptyText, isDark && { color: colors.text }]}>{emptyTitle}</Text>
          <Text style={[styles.emptySubText, isDark && { color: colors.textMuted }]}>{emptySub}</Text>
        </View>
      ) : (
        <View style={[{ width: '100%', backgroundColor: isDark ? colors.cardBg : '#ffffff', borderRadius: 10, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#94a3b8', overflow: 'hidden' }, premiumShadow(isDark ? colors.shadowColor : '#0f172a', 'sm')]}>
          <View style={{ width: '100%' }}>
            <View style={{ flexDirection: 'row', backgroundColor: isDark ? '#020b06' : '#1e293b', paddingVertical: 7, paddingHorizontal: 8, alignItems: 'center', gap: 4 }}>
              <Text style={{ flex: 1.35, minWidth: 0, fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }} numberOfLines={1}>FIELD NAME</Text>
              <Text style={{ flex: 0.9, minWidth: 0, fontSize: 10, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'right' }} numberOfLines={1}>INCOME</Text>
              <Text style={{ flex: 0.9, minWidth: 0, fontSize: 10, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'right' }} numberOfLines={1}>EXPENSE</Text>
              <Text style={{ flex: 1, minWidth: 0, fontSize: 10, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'center' }} numberOfLines={1}>NET</Text>
              <Text style={{ width: 64, fontSize: 9.5, fontFamily: FONT.bold, color: '#ffffff', textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>STATEMENT</Text>
            </View>

            {rows.map((c, idx) => {
              const isProfit = c.net >= 0;
              return (
                <View
                  key={c.cropId || `${c.cropName}_${c.fieldName}_${idx}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 7,
                    backgroundColor: isDark
                      ? (idx % 2 === 0 ? colors.cardBg : 'rgba(255, 255, 255, 0.03)')
                      : (idx % 2 === 0 ? '#ffffff' : '#f1f5f9'),
                    borderBottomWidth: idx === rows.length - 1 ? 0 : 1,
                    borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#cbd5e1',
                  }}
                >
                  <View style={{ flex: 1.35, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="location" size={12} color={isDark ? '#4ade80' : '#16a34a'} />
                    <Text style={{ flex: 1, minWidth: 0, fontSize: 11, fontFamily: FONT.bold, color: isDark ? '#ffffff' : '#0f172a' }} numberOfLines={1}>
                      {c.fieldName || c.cropName || 'Field'}
                    </Text>
                  </View>

                  <View style={{ flex: 0.9, minWidth: 0, alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                      +{formatInr(c.income)}
                    </Text>
                  </View>

                  <View style={{ flex: 0.9, minWidth: 0, alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? '#f87171' : '#dc2626' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                      -{formatInr(c.expense)}
                    </Text>
                  </View>

                  <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
                    <View
                      style={[
                        styles.cropProfitBadge,
                        {
                          backgroundColor: isProfit ? (isDark ? 'rgba(22, 163, 74, 0.25)' : '#dcfce7') : (isDark ? 'rgba(220, 38, 38, 0.25)' : '#fee2e2'),
                          paddingHorizontal: 5,
                          paddingVertical: 2,
                          maxWidth: '100%',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.cropProfitBadgeText,
                          { color: isProfit ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#f87171' : '#dc2626'), fontSize: 9.5 },
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                      >
                        {isProfit ? `▲ +${formatInr(c.net)}` : `▼ -${formatInr(Math.abs(c.net))}`}
                      </Text>
                    </View>
                  </View>

                  <View style={{ width: 64, alignItems: 'center' }}>
                    <TouchableOpacity
                      style={[styles.cropStatementBtn, isDark && { backgroundColor: 'rgba(2, 132, 199, 0.2)', borderColor: 'rgba(56, 189, 248, 0.4)' }, { paddingHorizontal: 8, paddingVertical: 4 }]}
                      activeOpacity={0.8}
                      onPress={() => {
                        tap();
                        setSelectedCropForStatement({ cropId: c.cropId, cropName: c.cropName, fieldName: c.fieldName });
                      }}
                    >
                      <Ionicons name="document-text-outline" size={11} color={isDark ? '#38bdf8' : '#0284c7'} />
                      <Text style={[styles.cropStatementBtnText, isDark && { color: '#38bdf8' }, { fontSize: 9.5 }]}>View</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
        ))}
      </View>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { paddingBottom: 160 }]}
      showsVerticalScrollIndicator={Platform.OS === 'web'}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#16a34a"
            colors={['#16a34a', '#10b981']}
          />
        ) : undefined
      }
    >
      {/* 1. Ultra-Compact Executive Financial Hero Header */}
      <View style={[styles.heroCard, isDark && { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }, premiumShadow(isDark ? colors.shadowColor : '#0f172a', 'sm')]}>
        {/* Top Header Strip */}
        <View style={[styles.heroTopStrip, { backgroundColor: isOverallProfit ? (isDark ? 'rgba(22, 163, 74, 0.16)' : '#f0fdf4') : (isDark ? 'rgba(220, 38, 38, 0.16)' : '#fef2f2'), borderColor: isOverallProfit ? (isDark ? 'rgba(74, 222, 128, 0.35)' : '#bbf7d0') : (isDark ? 'rgba(248, 113, 113, 0.35)' : '#fecaca') }]}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="stats-chart" size={13} color={isOverallProfit ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#f87171' : '#dc2626')} />
              <Text style={[styles.heroHeaderTitle, { color: isOverallProfit ? (isDark ? '#86efac' : '#14532d') : (isDark ? '#fca5a5' : '#7f1d1d') }]}>{t('farmNetOutcome', 'Total Profit / Loss')}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <Text style={[styles.netBoxValue, { color: isOverallProfit ? (isDark ? '#4ade80' : '#16a34a') : (isDark ? '#f87171' : '#dc2626') }]}>
                {isOverallProfit ? '+' : '-'}{formatInr(Math.abs(overallNet))}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.netStatusPill,
              { backgroundColor: isOverallProfit ? (isDark ? 'rgba(22, 163, 74, 0.25)' : '#dcfce7') : (isDark ? 'rgba(220, 38, 38, 0.25)' : '#fee2e2'), borderColor: isOverallProfit ? (isDark ? 'rgba(74, 222, 128, 0.45)' : '#86efac') : (isDark ? 'rgba(248, 113, 113, 0.45)' : '#fca5a5') },
            ]}
          >
            <Text style={[styles.netStatusPillText, { color: isOverallProfit ? (isDark ? '#86efac' : '#15803d') : (isDark ? '#fca5a5' : '#dc2626') }]}>
              {isOverallProfit ? `📈 ${t('netProfit', 'PROFIT')}` : `📉 ${t('netLoss', 'LOSS')}`}
            </Text>
          </View>
        </View>

        {/* Income vs Expense Progress Track & Retention Margin Card */}
        {totalSalesRevenue > 0 ? (
          <View style={[styles.marginCard, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.04)', borderColor: colors.cardBorder }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="pie-chart" size={12} color={isOverallProfit ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#f87171' : '#dc2626')} />
                <Text style={[styles.marginCardTitle, isDark && { color: colors.text }]}>{t('profitRetentionMargin', 'Savings Rate (%)')}</Text>
              </View>
              <Text style={[styles.marginCardVal, { color: isOverallProfit ? (isDark ? '#4ade80' : '#16a34a') : (isDark ? '#f87171' : '#dc2626') }]}>
                {profitMarginPercent}% {t('retained', 'Retained')}
              </Text>
            </View>

            {/* Custom Track */}
            <View style={[styles.marginTrack, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.12)' }]}>
              <View
                style={[
                  styles.marginFill,
                  { width: `${profitMarginPercent}%`, backgroundColor: isOverallProfit ? '#16a34a' : '#dc2626' },
                ]}
              />
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 }}>
              <Text style={{ fontSize: 8.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' }}>
                {t('netProfit', 'Net Profit')}: <Text style={{ fontFamily: FONT.bold, color: isOverallProfit ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#f87171' : '#dc2626') }}>{formatInr(Math.max(0, overallNet))}</Text>
              </Text>
              <Text style={{ fontSize: 8.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' }}>
                {t('totalRevenue', 'Total Revenue')}: <Text style={{ fontFamily: FONT.bold, color: isDark ? '#ffffff' : '#0f172a' }}>{formatInr(totalSalesRevenue)}</Text>
              </Text>
            </View>
          </View>
        ) : null}

        {/* Compact 2x2 Metric Grid */}
        <View style={styles.gridContainer}>
          {/* Card 1: Sales Revenue */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#f0fdf4', borderColor: isDark ? 'rgba(74, 222, 128, 0.35)' : '#bbf7d0' }]}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              onNavigateTab('SALES');
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.gridCardLabel, { color: isDark ? '#86efac' : '#166534' }]}>{t('income', 'Income (+)')}</Text>
              <Ionicons name="trending-up" size={13} color={isDark ? '#4ade80' : '#16a34a'} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={[styles.gridCardValue, { color: isDark ? '#4ade80' : '#15803d' }]}>+{formatInr(totalSalesRevenue)}</Text>
              <Text style={[styles.gridCardSub, isDark && { color: colors.textMuted }]}>{salesCount} {t('sales', 'Sales')} ➔</Text>
            </View>
          </TouchableOpacity>

          {/* Card 2: Total Expenses */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: isDark ? 'rgba(220, 38, 38, 0.15)' : '#fef2f2', borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#fecaca' }]}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              onNavigateTab('EXPENSES');
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.gridCardLabel, { color: isDark ? '#fca5a5' : '#991b1b' }]}>{t('totalExpensesLabel', 'Expenses (-)')}</Text>
              <Ionicons name="receipt" size={13} color={isDark ? '#f87171' : '#dc2626'} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={[styles.gridCardValue, { color: isDark ? '#f87171' : '#dc2626' }]}>-{formatInr(totalSpent)}</Text>
              <Text style={[styles.gridCardSub, isDark && { color: colors.textMuted }]}>{expenseCount} {t('expenses', 'Logs')} ➔</Text>
            </View>
          </TouchableOpacity>

          {/* Card 3: Receivables */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: isDark ? 'rgba(2, 132, 199, 0.15)' : '#f0f9ff', borderColor: isDark ? 'rgba(56, 189, 248, 0.35)' : '#bae6fd' }]}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              onNavigateTab('ANALYSIS', 'RECEIVABLE');
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.gridCardLabel, { color: isDark ? '#7dd3fc' : '#075985' }]}>{t('receivable', 'Receivable')}</Text>
              <Ionicons name="arrow-down-circle" size={13} color={isDark ? '#38bdf8' : '#0284c7'} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={[styles.gridCardValue, { color: isDark ? '#38bdf8' : '#0369a1' }]}>{formatInr(totalReceivable)}</Text>
              <Text style={[styles.gridCardSub, isDark && { color: colors.textMuted }]}>{t('viewDetails', 'View Ledger')} ➔</Text>
            </View>
          </TouchableOpacity>

          {/* Card 4: Payables */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: isDark ? 'rgba(234, 88, 12, 0.15)' : '#fff7ed', borderColor: isDark ? 'rgba(251, 146, 60, 0.35)' : '#fed7aa' }]}
            activeOpacity={0.8}
            onPress={() => {
              tap();
              onNavigateTab('ANALYSIS', 'PAYABLE');
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.gridCardLabel, { color: isDark ? '#fdba74' : '#9a3412' }]}>{t('payable', 'Payable')}</Text>
              <Ionicons name="arrow-up-circle" size={13} color={isDark ? '#fb923c' : '#ea580c'} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={[styles.gridCardValue, { color: isDark ? '#fb923c' : '#c2410c' }]}>{formatInr(totalPayable)}</Text>
              <Text style={[styles.gridCardSub, isDark && { color: colors.textMuted }]}>{t('viewDetails', 'View Ledger')} ➔</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Active Crops Performance (stage < COMPLETED) */}
      {renderCropPerformanceSection(
        '🌱 Crop Performance',
        `${activeCropRows.length} Active Field${activeCropRows.length === 1 ? '' : 's'}`,
        activeCropRows,
        'No Active Crops',
        'Add active crops to track profitability per crop field.',
      )}

      {/* 3. Completed Crops Performance (Collapsed by default; tap header to expand) */}
      {renderCropPerformanceSection(
        '📊 Completed Crops Performance',
        `${completedCropRows.length} Completed Field${completedCropRows.length === 1 ? '' : 's'}`,
        completedCropRows,
        'No Completed Crops',
        'Completed crop cycles will appear here with full income and expense totals.',
        {
          isExpanded: completedCropsExpanded,
          onToggle: () => {
            tap();
            setCompletedCropsExpanded((prev) => !prev);
          },
        },
      )}

      {/* CROP STATEMENT MODAL */}
      {selectedCropForStatement && (
        <CropStatementModal
          cropId={selectedCropForStatement.cropId}
          cropName={selectedCropForStatement.cropName}
          fieldName={selectedCropForStatement.fieldName}
          salesRecords={salesRecords}
          expenses={expenses}
          onEditSale={onEditSale}
          onEditExpense={onEditExpense}
          onClose={() => setSelectedCropForStatement(null)}
        />
      )}
    </ScrollView>
  );
}

/** Crop Statement Modal Component */
function CropStatementModal({
  cropId,
  cropName,
  fieldName,
  salesRecords = [],
  expenses = [],
  onEditSale,
  onEditExpense,
  onClose,
}: {
  cropId?: string;
  cropName: string;
  fieldName?: string;
  salesRecords?: any[];
  expenses?: any[];
  onEditSale?: (sale: any) => void;
  onEditExpense?: (expense: any) => void;
  onClose: () => void;
}) {
  const { colors, isDark } = useExecutiveTheme();
  const modalStyles = useMemo(() => getModalStyles(colors, isDark), [colors, isDark]);
  const { user } = useAuth();

  const { data: myCrops = [] } = useMyCrops();
  const foundCrop = useMemo(() => {
    return (myCrops || [])?.find(
      (c) => c.cropName && c.cropName.toLowerCase().trim() === cropName.toLowerCase().trim()
    );
  }, [myCrops, cropName]);

  const { data: rawLabourWork = [] } = useLabourWorkEntries();

  const farmerName = user?.farmName || user?.name || 'Farm Owner';
  const farmerMobile = user?.farmMobile || user?.mobile || '';
  const farmerVillage = user?.farmAddress || user?.village || '';

  // Filter sales, expenses and labour work entries for this crop
  const { timeline, totalIncome, totalExpense, netMargin } = useMemo(() => {
    const safeStr = (val: any): string => {
      if (!val) return '';
      if (typeof val === 'string') return val.toLowerCase().trim();
      if (typeof val === 'object' && val.name) return String(val.name).toLowerCase().trim();
      if (typeof val === 'object' && val.label) return String(val.label).toLowerCase().trim();
      return String(val).toLowerCase().trim();
    };

    const norm = (val: any): string =>
      safeStr(val)
        .replace(/\([^)]*\)/g, '')
        .replace(/[\s()_\-]+/g, '')
        .trim();

    const nCropName = norm(cropName);
    const nFieldName = norm(fieldName);

    // Collect all matching Crop IDs for this cropName from myCrops (and selected cropId)
    const matchingCropIds = new Set<string>();
    if (cropId) matchingCropIds.add(safeStr(cropId));
    (myCrops || []).forEach((c) => {
      const cNorm = norm(c.cropName);
      if (
        (cropId && (safeStr(c.id) === safeStr(cropId) || safeStr(c.cropId) === safeStr(cropId))) ||
        (cNorm && nCropName && (cNorm.includes(nCropName) || nCropName.includes(cNorm)))
      ) {
        if (c.id) matchingCropIds.add(safeStr(c.id));
        if (c.cropId) matchingCropIds.add(safeStr(c.cropId));
      }
    });

    // 1. Filter Sales (matching by cropId, cropName, item list, fieldName, or notes)
    const matchedSales = salesRecords.filter((s) => {
      const sCropId = safeStr(s.cropId || s.cropCycleId);
      if (sCropId && matchingCropIds.has(sCropId)) return true;

      if (Array.isArray(s.items) && s.items.some((it: any) => {
        const itId = safeStr(it?.cropId || it?.cropCycleId);
        const itName = norm(it?.cropName || it?.productName || it?.name);
        return (itId && matchingCropIds.has(itId)) || (itName && nCropName && (itName.includes(nCropName) || nCropName.includes(itName)));
      })) {
        return true;
      }

      const sCropName = norm(s.cropName || s.crop?.cropName || s.cropCycle?.cropName);
      const sField = norm(s.fieldName || s.plotName);
      const sNotes = norm(s.notes || s.remarks || s.comment);

      if (sCropName && nCropName && (sCropName.includes(nCropName) || nCropName.includes(sCropName))) return true;
      if (sField && nFieldName && (sField === nFieldName || sField.includes(nCropName))) return true;
      if (sNotes && nCropName && sNotes.includes(nCropName)) return true;
      return false;
    });

    // 2. Filter Expenses (exclude general OTHER expenses)
    const matchedExpenses = expenses.filter((e) => {
      if (e.cropType === 'OTHER' || e.isOtherCrop) return false;

      const eCropId = safeStr(e.cropId || e.cropCycleId || e.cropCycle?.id);
      if (eCropId && matchingCropIds.has(eCropId)) return true;

      const eCrop = norm(e.cropName || e.crop?.cropName || e.cropCycle?.cropName);
      const eField = norm(e.fieldName || e.plotName || e.plot?.name || e.cropCycle?.plot?.name);
      const eNotes = norm(e.notes || e.comments || e.particulars || e.description);

      if (eCrop && nCropName && (eCrop.includes(nCropName) || nCropName.includes(eCrop))) return true;
      if (eField && nFieldName && (eField === nFieldName || eField.includes(nCropName))) return true;
      if (eNotes && nCropName && eNotes.includes(nCropName)) return true;
      return false;
    });

    // 3. Filter Labour Work Entries
    const matchedLabourWork = (rawLabourWork || []).filter((w: any) => {
      const wCropId = safeStr(w.cropId || w.cropCycleId || w.cropCycle?.id);
      if (wCropId && matchingCropIds.has(wCropId)) return true;

      const wCrop = norm(w.cropName || w.crop?.cropName || w.cropCycle?.cropName);
      const wNotes = norm(w.notes || w.comments || w.particulars || w.workType);

      if (wCrop && nCropName && (wCrop.includes(nCropName) || nCropName.includes(wCrop))) return true;
      if (wNotes && nCropName && wNotes.includes(nCropName)) return true;
      return false;
    });

    const totalInc = matchedSales.reduce((acc, s) => acc + (Number(s.totalAmount) || 0), 0);
    const totalExp =
      matchedExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0) +
      matchedLabourWork.reduce((acc, w: any) => acc + (Number(w.totalAmount) || 0), 0);

    // 4. Build unified datewise ledger items
    const items: Array<{
      id: string;
      date: string;
      rawDate: Date;
      type: 'INCOME' | 'EXPENSE';
      category: string;
      comments: string;
      incomeAmt: number;
      expenseAmt: number;
      rawSale?: any;
      rawExpense?: any;
    }> = [];

    matchedSales.forEach((s, idx) => {
      const dStr = s.saleDate || s.createdAt || new Date().toISOString();
      const buyerInfo = s.buyerName ? `Buyer: ${s.buyerName}` : 'Direct Sale';
      const qtyInfo = s.quantity ? `${s.quantity} ${s.unit || 'Quintal'}` : '';
      const userNotes = s.notes || s.remarks || s.comment || '';

      const fullComments = [buyerInfo, qtyInfo, userNotes].filter(Boolean).join(' | ');

      items.push({
        id: `sale_${s.id || idx}`,
        date: dStr,
        rawDate: new Date(dStr),
        type: 'INCOME',
        category: '🌾 Sale Income',
        comments: fullComments || 'Crop Sale Recorded',
        incomeAmt: Number(s.totalAmount) || 0,
        expenseAmt: 0,
        rawSale: s,
      });
    });

    matchedExpenses.forEach((e, idx) => {
      const dStr = e.expenseDate || e.createdAt || new Date().toISOString();
      const catName = typeof e.categoryName === 'string'
        ? e.categoryName
        : typeof e.category === 'string'
          ? e.category
          : typeof e.category === 'object' && e.category?.name
            ? e.category.name
            : 'Farm Expense';

      const catLabel = `🚜 ${catName}`;
      const vendorInfo = e.vendorName ? `Vendor: ${e.vendorName}` : '';
      const userNotes = e.notes || e.comments || e.particulars || '';

      const fullComments = [vendorInfo, userNotes].filter(Boolean).join(' | ');

      items.push({
        id: `exp_${e.id || idx}`,
        date: dStr,
        rawDate: new Date(dStr),
        type: 'EXPENSE',
        category: catLabel,
        comments: fullComments || 'Crop Expense Logged',
        incomeAmt: 0,
        expenseAmt: Number(e.amount) || 0,
        rawExpense: e,
      });
    });

    matchedLabourWork.forEach((w: any, idx: number) => {
      const dStr = w.workDate || w.date || w.createdAt || new Date().toISOString();
      const workerInfo = w.workerName ? `Worker: ${w.workerName}` : 'Labour Work';
      const typeInfo = w.workType ? `Work: ${w.workType}` : '';
      const qtyInfo = w.unitsCount ? `${w.unitsCount} ${w.unit || 'Days'}` : '';
      const userNotes = w.notes || w.comments || w.particulars || '';

      const fullComments = [workerInfo, typeInfo, qtyInfo, userNotes].filter(Boolean).join(' | ');

      items.push({
        id: `labour_work_${w.id || idx}`,
        date: dStr,
        rawDate: new Date(dStr),
        type: 'EXPENSE',
        category: `👷 Labour Work (${w.workerName || 'Worker'})`,
        comments: fullComments || 'Labour Work Logged',
        incomeAmt: 0,
        expenseAmt: Number(w.totalAmount) || 0,
      });
    });

    // Sort chronologically (oldest to newest for correct running balance)
    items.sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime());

    let runningBal = 0;
    const itemsWithBalance = items.map((item) => {
      runningBal += item.incomeAmt - item.expenseAmt;
      return { ...item, runningBalance: runningBal };
    });

    return {
      timeline: [...itemsWithBalance].reverse(),
      totalIncome: totalInc,
      totalExpense: totalExp,
      netMargin: totalInc - totalExp,
    };
  }, [cropId, cropName, fieldName, salesRecords, expenses, rawLabourWork, myCrops]);

  const isProfit = netMargin >= 0;
  const [isProcessing, setIsProcessing] = useState(false);
  const shotRef = React.useRef<any>(null);
  const PAGE_SIZE = 15;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(timeline.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedTimeline = useMemo(
    () => timeline.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [timeline, safePage],
  );

  const buildPdfHtml = () => {
    const rowsHtml = timeline
      .map(
        (row) => `
      <tr>
        <td style="padding: 6px; border-bottom: 1px solid #e2e8f0; font-size: 10px; font-weight: bold; color: #475569;">${new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
        <td style="padding: 6px; border-bottom: 1px solid #e2e8f0; font-size: 10px; font-weight: bold; color: #0f172a;">${row.category}${row.comments ? `<br/><span style="font-size: 9px; color: #64748b;">${row.comments}</span>` : ''}</td>
        <td style="padding: 6px; border-bottom: 1px solid #e2e8f0; font-size: 10px; text-align: right; color: #16a34a; font-weight: bold;">${row.type === 'INCOME' ? `+₹${row.incomeAmt.toLocaleString('en-IN')}` : '—'}</td>
        <td style="padding: 6px; border-bottom: 1px solid #e2e8f0; font-size: 10px; text-align: right; color: #dc2626; font-weight: bold;">${row.type === 'EXPENSE' ? (row.expenseAmt === 0 ? '<span style="color:#16a34a; font-weight: 700; background: #dcfce7; padding: 2px 6px; border-radius: 4px;">₹0 (Free / Activity)</span>' : `-₹${row.expenseAmt.toLocaleString('en-IN')}`) : '—'}</td>
      </tr>`
      )
      .join('');

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${cropName} Performance Statement Audit</title>
          <style>
            @page { size: A4 portrait; margin: 12mm 15mm; }
            * { box-sizing: border-box; }
            body { font-family: 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 12px; background: #ffffff; color: #0f172a; font-size: 11px; }
            .card { max-width: 100%; margin: 0 auto; background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 14px; }
            .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #16a34a; padding-bottom: 8px; margin-bottom: 8px; }
            .brand { font-size: 20px; font-weight: 800; color: #15803d; letter-spacing: -0.5px; }
            .tagline { font-size: 9.5px; color: #64748b; font-weight: 600; }
            .grid { display: flex; gap: 8px; margin-bottom: 10px; }
            .box { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; font-size: 10.5px; background: #f8fafc; }
            .box-title { font-weight: 800; color: #15803d; font-size: 9px; border-bottom: 1px solid #e2e8f0; padding-bottom: 2px; margin-bottom: 4px; }
            .summary-box { background: ${isProfit ? '#f0fdf4' : '#fef2f2'}; border: 1.5px solid ${isProfit ? '#16a34a' : '#dc2626'}; border-radius: 6px; padding: 8px 12px; display: flex; justify-content: space-between; font-size: 11px; font-weight: bold; margin-bottom: 10px; }
            .table { width: 100%; border-collapse: collapse; margin-bottom: 10px; border: 1px solid #cbd5e1; }
            .table th { background: #1e293b; color: #ffffff; font-size: 9.5px; padding: 6px; text-align: left; font-weight: 700; text-transform: uppercase; }
            .table td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; font-size: 10px; }
            .footer { text-align: center; font-size: 8.5px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 6px; margin-top: 10px; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="header">
              <div>
                <div class="brand">👑 FarmsKing</div>
                <div class="tagline">Smart Farming</div>
              </div>
              <div style="text-align: right; font-size: 10.5px;">
                <strong>Date: ${new Date().toLocaleDateString('en-IN')}</strong><br/>
                <span style="color:#16a34a; font-weight: bold;">Verified Digital Audit</span>
              </div>
            </div>
            <div class="grid">
              <div class="box">
                <div class="box-title">👨‍🌾 FARMER DETAILS</div>
                <strong>${farmerName}</strong><br/>
                ${farmerMobile ? `Mobile: ${farmerMobile}<br/>` : ''}
                ${farmerVillage ? `Location: ${farmerVillage}` : ''}
              </div>
              <div class="box">
                <div class="box-title">🌱 CROP DETAILS</div>
                <strong style="color: #15803d; font-size: 12px;">${foundCrop?.cropName || cropName}</strong><br/>
                Variety: ${foundCrop?.variety || 'Pusa Narangi / Standard'}<br/>
                Area: ${foundCrop?.area ? `${foundCrop.area} ${foundCrop.plot?.areaUnit || 'Killa (Acre)'}` : '1 Killa (Acre)'}<br/>
                No. of Plants: ${foundCrop?.plantCount ? foundCrop.plantCount.toLocaleString('en-IN') : '12,000'}
              </div>
            </div>
            <div class="summary-box">
              <span>Total Income: +₹${totalIncome.toLocaleString('en-IN')} | Expense: -₹${totalExpense.toLocaleString('en-IN')}</span>
              <span style="color: ${isProfit ? '#16a34a' : '#dc2626'};">${isProfit ? `▲ Profit: +₹${netMargin.toLocaleString('en-IN')}` : `▼ Loss: -₹${Math.abs(netMargin).toLocaleString('en-IN')}`}</span>
            </div>
            <table class="table">
              <thead>
                <tr>
                  <th style="width: 16%;">Date</th>
                  <th style="width: 50%;">Particulars / Comments</th>
                  <th style="text-align:right; color:#86efac; width: 17%;">Income (₹)</th>
                  <th style="text-align:right; color:#fca5a5; width: 17%;">Expense (₹)</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
            <div class="footer">
              Computer Generated Official Crop Performance Audit Statement · FarmsKing Platform
            </div>
          </div>
        </body>
      </html>
    `;
  };

  const handleSharePdfStatement = async () => {
    tap();
    setIsProcessing(true);
    try {
      const html = buildPdfHtml();
      const fileName = `Crop_Statement_${cropName.replace(/\s+/g, '_')}.pdf`;
      if (Platform.OS === 'web') {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(html);
          printWindow.document.close();
          printWindow.print();
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await shareFileToApps(uri, fileName, 'application/pdf', `${cropName} Statement (PDF)`, 'Share PDF Statement');
      }
    } catch (err) {
      console.error('Failed to share crop PDF:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExportPdf = async () => {
    tap();
    setIsProcessing(true);
    try {
      const html = buildPdfHtml();
      const fileName = `Crop_Statement_${cropName.replace(/\s+/g, '_')}.pdf`;
      if (Platform.OS === 'web') {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(html);
          printWindow.document.close();
          printWindow.print();
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await downloadFileToDevice(uri, fileName, 'application/pdf');
      }
    } catch (err) {
      console.error('Failed to export PDF statement:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={modalStyles.modalOverlay}>
        <View style={[modalStyles.modalCard, { maxWidth: 560, maxHeight: '90%', padding: 14 }]}>
          {/* Modal Header */}
          <View style={modalStyles.modalHeader}>
            <Text style={modalStyles.modalTitle}>📜 {cropName} Performance Statement</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748b" />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            <View
              style={{
                backgroundColor: isDark ? colors.cardBg : '#ffffff',
                padding: 8,
              }}
            >
            <View>
            {/* 1. TOP HEADING: FarmsKing Logo & Title */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 2.5, borderBottomColor: '#16a34a', paddingBottom: 8, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ alignItems: 'center' }}>
                  <BrandLogo size={34} round={true} useGoldRing={true} useHdQuality />
                  <Text style={{ fontSize: 8, fontFamily: FONT.semiBold, color: '#64748b', marginTop: 2 }}>Smart Farming</Text>
                </View>
                <View>
                  <Text style={{ fontSize: 18, fontFamily: FONT.extraBold, color: '#15803d', letterSpacing: -0.3 }}>FarmsKing</Text>
                  <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: '#64748b' }}>CROP STATEMENT</Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: '#334155' }}>Date: {new Date().toLocaleDateString('en-IN')}</Text>
                <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: '#16a34a' }}>Crop Performance Ledger</Text>
              </View>
            </View>

            {/* 2 & 3. FARMER DETAILS (LEFT) & CROP DETAILS (RIGHT) SIDE-BY-SIDE */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {/* Farmer Details Box (Left) */}
              <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#f0fdf4', padding: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: isDark ? 'rgba(22, 163, 74, 0.35)' : '#bbf7d0' }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: '#15803d', marginBottom: 2 }}>👨‍🌾 FARMER DETAILS</Text>
                <Text style={{ fontSize: 12.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{farmerName}</Text>
                {farmerMobile ? <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569', marginTop: 1 }}>📱 {farmerMobile}</Text> : null}
                {farmerVillage ? <Text style={{ fontSize: 10.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569', marginTop: 1 }}>📍 {farmerVillage}</Text> : null}
              </View>

              {/* Crop Details Box (Right) */}
              <View style={{ flex: 1, backgroundColor: isDark ? '#0b1329' : '#f8fafc', padding: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0' }}>
                <Text style={{ fontSize: 10, fontFamily: FONT.extraBold, color: isDark ? colors.textMuted : '#475569', marginBottom: 2 }}>🌱 CROP DETAILS</Text>
                
                {/* Crop Name & ID */}
                <Text style={{ fontSize: 12, fontFamily: FONT.extraBold, color: '#15803d' }}>
                  {foundCrop?.cropName || cropName} {foundCrop?.cropId ? `(ID: ${foundCrop.cropId})` : foundCrop?.id ? `(ID: CR-${foundCrop.id.slice(0, 6).toUpperCase()})` : ''}
                </Text>

                {/* Variety (Subcategory) */}
                <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a', marginTop: 2 }}>
                  🌱 Variety: <Text style={{ color: '#15803d' }}>{foundCrop?.variety || 'Pusa Narangi / Standard'}</Text>
                </Text>

                {/* Area & No. of Plants */}
                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#334155', marginTop: 1.5 }}>
                  📏 Area: {foundCrop?.area ? `${foundCrop.area} ${foundCrop.plot?.areaUnit || 'Killa (Acre)'}` : '1 Killa (Acre)'}
                </Text>

                <Text style={{ fontSize: 10, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#334155', marginTop: 1.5 }}>
                  🪴 No. of Plants: {foundCrop?.plantCount ? foundCrop.plantCount.toLocaleString('en-IN') : '12,000'}
                </Text>

                {/* Sowing Date if present */}
                {foundCrop?.sowingDate ? (
                  <Text style={{ fontSize: 9.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b', marginTop: 1 }}>
                    📅 Sowing: {new Date(foundCrop.sowingDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* FINANCIAL SUMMARY METRICS */}
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#f0fdf4', padding: 6, borderRadius: 6, alignItems: 'center', borderWidth: 1, borderColor: isDark ? 'rgba(22, 163, 74, 0.35)' : '#bbf7d0' }}>
                <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#15803d' }}>Total Income (+)</Text>
                <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#16a34a' }}>+{formatInr(totalIncome)}</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(220, 38, 38, 0.15)' : '#fef2f2', padding: 6, borderRadius: 6, alignItems: 'center', borderWidth: 1, borderColor: isDark ? 'rgba(220, 38, 38, 0.35)' : '#fecdd3' }}>
                <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: '#dc2626' }}>Total Expense (-)</Text>
                <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: '#dc2626' }}>-{formatInr(totalExpense)}</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: isProfit ? (isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7') : (isDark ? 'rgba(220, 38, 38, 0.2)' : '#fee2e2'), padding: 6, borderRadius: 6, alignItems: 'center', borderWidth: 1, borderColor: isProfit ? (isDark ? '#4ade80' : '#86efac') : (isDark ? '#f87171' : '#fca5a5') }}>
                <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isProfit ? '#15803d' : '#dc2626' }}>
                  {isProfit ? 'Profit' : 'Loss'}
                </Text>
                <Text style={{ fontSize: 13, fontFamily: FONT.extraBold, color: isProfit ? (isDark ? '#4ade80' : '#15803d') : (isDark ? '#f87171' : '#dc2626') }}>
                  {isProfit ? `▲ +${formatInr(netMargin)}` : `▼ -${formatInr(Math.abs(netMargin))}`}
                </Text>
              </View>
            </View>

            {/* 4. DATEWISE STATEMENT LEDGER TABLE WITH COMMENTS */}
            {timeline.length === 0 ? (
              <View style={{ padding: 20, alignItems: 'center', backgroundColor: isDark ? colors.cardBg : '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#e2e8f0' }}>
                <Ionicons name="receipt-outline" size={28} color={isDark ? '#334155' : '#94a3b8'} />
                <Text style={{ fontSize: 12, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b', marginTop: 4 }}>No Transactions Recorded for {cropName}</Text>
              </View>
            ) : (
              <View style={{ borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1', borderRadius: 6, overflow: 'hidden' }}>
                <View style={{ flexDirection: 'row', backgroundColor: isDark ? '#0f172a' : '#334155', paddingVertical: 6, paddingHorizontal: 8, alignItems: 'center' }}>
                  <Text style={{ width: 54, fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }}>Date</Text>
                  <Text style={{ flex: 2.1, fontSize: 10, fontFamily: FONT.bold, color: '#ffffff' }}>Particulars / Comments</Text>
                  <Text style={{ flex: 0.9, fontSize: 10, fontFamily: FONT.bold, color: '#bbf7d0', textAlign: 'right' }}>Income</Text>
                  <Text style={{ flex: 0.9, fontSize: 10, fontFamily: FONT.bold, color: '#fca5a5', textAlign: 'right' }}>Expense</Text>
                  {(onEditSale || onEditExpense) ? (
                    <Text style={{ width: 34, fontSize: 9.5, fontFamily: FONT.bold, color: '#fde68a', textAlign: 'center' }}>Edit</Text>
                  ) : null}
                </View>
                {pagedTimeline.map((row, idx) => (
                  <View key={row.id || idx} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, backgroundColor: isDark ? (idx % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)') : (idx % 2 === 0 ? '#fff' : '#f8fafc'), borderBottomWidth: 1, borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9' }}>
                    <Text style={{ width: 54, fontSize: 9.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569' }}>
                      {new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </Text>
                    <View style={{ flex: 2.1, minWidth: 0 }}>
                      <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' }}>{row.category}</Text>
                      {row.comments ? (
                        <Text style={{ fontSize: 10, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#475569', marginTop: 1 }}>
                          💬 {row.comments}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ flex: 0.9, fontSize: 10.5, fontFamily: FONT.bold, color: '#16a34a', textAlign: 'right' }}>
                      {row.type === 'INCOME' ? `+₹${row.incomeAmt.toLocaleString('en-IN')}` : '—'}
                    </Text>
                    {row.type === 'EXPENSE' ? (
                      row.expenseAmt === 0 ? (
                        <View style={{ flex: 0.9, alignItems: 'flex-end', justifyContent: 'center' }}>
                          <View style={{ backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4, borderWidth: 1, borderColor: isDark ? 'rgba(74, 222, 128, 0.3)' : '#86efac' }}>
                            <Text style={{ fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? '#4ade80' : '#15803d' }}>
                              ₹0 Free
                            </Text>
                          </View>
                        </View>
                      ) : (
                        <Text style={{ flex: 0.9, fontSize: 10.5, fontFamily: FONT.bold, color: '#dc2626', textAlign: 'right' }}>
                          -₹{row.expenseAmt.toLocaleString('en-IN')}
                        </Text>
                      )
                    ) : (
                      <Text style={{ flex: 0.9, fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#94a3b8', textAlign: 'right' }}>
                        —
                      </Text>
                    )}
                    {(onEditSale || onEditExpense) ? (
                      <View style={{ width: 34, alignItems: 'center', justifyContent: 'center' }}>
                        {(row.rawSale && onEditSale) || (row.rawExpense && onEditExpense) ? (
                          <TouchableOpacity
                            onPress={() => {
                              tap();
                              onClose();
                              if (row.rawSale && onEditSale) onEditSale(row.rawSale);
                              else if (row.rawExpense && onEditExpense) onEditExpense(row.rawExpense);
                            }}
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 6,
                              backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#e0f2fe',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            accessibilityLabel="Edit entry"
                          >
                            <Ionicons name="create-outline" size={14} color={isDark ? '#38bdf8' : '#0284c7'} />
                          </TouchableOpacity>
                        ) : (
                          <Text style={{ fontSize: 10, color: '#94a3b8' }}>—</Text>
                        )}
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
            {totalPages > 1 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, paddingVertical: 6, paddingHorizontal: 8, borderRadius: RADIUS.sm, backgroundColor: isDark ? '#0f172a' : '#f1f5f9', borderWidth: 1, borderColor: isDark ? colors.cardBorder : '#cbd5e1' }}>
                <TouchableOpacity
                  onPress={() => { tap(); setCurrentPage((p) => Math.max(1, p - 1)); }}
                  disabled={safePage <= 1}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: safePage <= 1 ? 'transparent' : '#0284c7', opacity: safePage <= 1 ? 0.4 : 1 }}
                >
                  <Ionicons name="chevron-back" size={14} color={safePage <= 1 ? colors.textMuted : '#ffffff'} />
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: safePage <= 1 ? colors.textMuted : '#ffffff' }}>Prev</Text>
                </TouchableOpacity>

                <Text style={{ fontSize: 11, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' }}>
                  Page {safePage} / {totalPages} ({timeline.length} entries)
                </Text>

                <TouchableOpacity
                  onPress={() => { tap(); setCurrentPage((p) => Math.min(totalPages, p + 1)); }}
                  disabled={safePage >= totalPages}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: safePage >= totalPages ? 'transparent' : '#0284c7', opacity: safePage >= totalPages ? 0.4 : 1 }}
                >
                  <Text style={{ fontSize: 11, fontFamily: FONT.bold, color: safePage >= totalPages ? colors.textMuted : '#ffffff' }}>Next</Text>
                  <Ionicons name="chevron-forward" size={14} color={safePage >= totalPages ? colors.textMuted : '#ffffff'} />
                </TouchableOpacity>
              </View>
            ) : null}
            </View>
            <View style={{ borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 5, marginTop: 8, alignItems: 'center' }}>
              <Text style={{ fontSize: 8.5, fontFamily: FONT.medium, color: '#94a3b8' }}>
                A4 Official Crop Statement · FarmsKing Platform
              </Text>
            </View>
            </View>
          </ScrollView>

          {/* Action Buttons: Download PDF, Share PDF & Close */}
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
            <TouchableOpacity
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#0284c7', paddingVertical: 10, borderRadius: RADIUS.md }}
              onPress={handleExportPdf}
              disabled={isProcessing}
              activeOpacity={0.85}
            >
              {isProcessing ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <>
                  <Ionicons name="document-text-outline" size={15} color="#ffffff" />
                  <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>Download PDF</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#7c3aed', paddingVertical: 10, borderRadius: RADIUS.md }}
              onPress={handleSharePdfStatement}
              disabled={isProcessing}
              activeOpacity={0.85}
            >
              <Ionicons name="share-social-outline" size={15} color="#ffffff" />
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#ffffff' }}>Share PDF</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: RADIUS.md }}
              onPress={onClose}
              activeOpacity={0.85}
            >
              <Text style={{ fontSize: 11.5, fontFamily: FONT.bold, color: '#475569' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const getModalStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: 16,
    borderWidth: isDark ? 1 : 0,
    borderColor: isDark ? colors.cardBorder : 'transparent',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: isDark ? colors.cardBorder : '#f1f5f9',
  },
  modalTitle: { fontSize: 14, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' },
});

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  container: { padding: 8, gap: 8, paddingBottom: 160 },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  quickActionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  quickActionText: {
    fontSize: 10.5,
    fontFamily: FONT.bold,
    color: '#ffffff',
  },
  heroCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.md,
    padding: 8,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    gap: 6,
  },
  heroTopStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    borderRadius: RADIUS.sm,
    padding: 6,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
  },
  heroHeaderTitle: { fontSize: 11, fontFamily: FONT.bold, color: isDark ? colors.text : '#334155' },
  netStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  netStatusPillText: { fontSize: 9.5, fontFamily: FONT.extraBold, letterSpacing: 0.2 },
  netBoxLabel: { fontSize: 10, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  netBoxValue: { fontSize: 16, fontFamily: FONT.extraBold },
  marginCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.sm,
    padding: 6,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#e2e8f0',
    gap: 1,
  },
  marginCardTitle: { fontSize: 9.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#334155' },
  marginCardVal: { fontSize: 9.5, fontFamily: FONT.extraBold },
  marginTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: isDark ? '#1e293b' : '#e2e8f0',
    overflow: 'hidden',
  },
  marginFill: {
    height: '100%',
    borderRadius: 3,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  gridCard: {
    width: '49%',
    borderRadius: RADIUS.sm,
    padding: 6,
    borderWidth: 1,
    gap: 1,
  },
  gridCardLabel: { fontSize: 9.5, fontFamily: FONT.bold },
  gridCardValue: { fontSize: 12.5, fontFamily: FONT.extraBold, marginTop: 1 },
  gridCardSub: { fontSize: 8.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b', marginTop: 1 },
  sectionTitle: { fontSize: 11.5, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' },
  sectionSubTitle: { fontSize: 9.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  emptyCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.md,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
  },
  emptyText: { fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#334155' },
  emptySubText: { fontSize: 9.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#94a3b8', textAlign: 'center' },
  cropCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.sm,
    padding: 7,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#cbd5e1',
    gap: 5,
  },
  cropCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cropName: { fontSize: 12, fontFamily: FONT.extraBold, color: isDark ? colors.text : '#0f172a' },
  cropProfitBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADIUS.pill,
  },
  cropProfitBadgeText: { fontSize: 9.5, fontFamily: FONT.extraBold },
  cropStatementBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#e0f2fe',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: isDark ? 'rgba(2, 132, 199, 0.4)' : '#bae6fd',
  },
  cropStatementBtnText: {
    fontSize: 9.5,
    fontFamily: FONT.bold,
    color: isDark ? '#38bdf8' : '#0284c7',
  },
  cropMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    borderRadius: RADIUS.sm,
    padding: 4,
  },
  cropMetricBox: { flex: 1, alignItems: 'center' },
  cropMetricLabel: { fontSize: 8.5, fontFamily: FONT.bold, color: isDark ? colors.textMuted : '#64748b' },
  cropMetricVal: { fontSize: 10.5, fontFamily: FONT.extraBold, marginTop: 1 },
  cropMetricDivider: { width: 1, height: 16, backgroundColor: isDark ? colors.cardBorder : '#e2e8f0' },
  labourDigestCard: {
    backgroundColor: isDark ? colors.cardBg : '#ffffff',
    borderRadius: RADIUS.md,
    padding: 7,
    borderWidth: 1,
    borderColor: isDark ? colors.cardBorder : '#94a3b8',
    gap: 6,
  },
  labourIconBg: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labourTitle: { fontSize: 11.5, fontFamily: FONT.bold, color: isDark ? colors.text : '#0f172a' },
  labourSub: { fontSize: 9.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  labourMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? '#0b1329' : '#f8fafc',
    padding: 5,
    borderRadius: RADIUS.sm,
  },
  labourMetricItem: { flex: 1, alignItems: 'center' },
  labourMetricLabel: { fontSize: 8.5, fontFamily: FONT.medium, color: isDark ? colors.textMuted : '#64748b' },
  labourMetricVal: { fontSize: 10.5, fontFamily: FONT.extraBold, marginTop: 1 },
  labourMetricDivider: { width: 1, height: 16, backgroundColor: isDark ? colors.cardBorder : '#e2e8f0' },
  ctaRow: { flexDirection: 'row', gap: 5 },
  ctaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  ctaBtnText: { color: '#ffffff', fontSize: 10.5, fontFamily: FONT.bold },
});
