import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { FONT } from '@/constants/theme';

export default function AdminShippingPolicyScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobile = width <= 768;
  const [isDay] = useState(true);

  return (
    <View style={[styles.root, isDay ? styles.rootDay : styles.rootNight]}>
      <Stack.Screen options={{ headerShown: false, title: 'Shipping & Delivery Policy • FarmsKing' }} />
      <ScrollView contentContainerStyle={[styles.scrollContent, isMobile && styles.scrollContentMobile]}>
        <View style={styles.container}>
          <TouchableOpacity style={styles.backRow} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={16} color="#059669" />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <View style={styles.card}>
            <Text style={styles.title}>Shipping & Delivery Policy</Text>
            <Text style={styles.sub}>FARMSKING TECHNOLOGIES PRIVATE LIMITED • CIN: U62013PB2026PTC070389 • PAN: AAHCF3566C</Text>
            <Text style={styles.body}>
              • Dispatch & Processing: Orders are processed after verification and seller confirmation on working days (excluding Sundays/holidays); dispatch timelines are indicative.{'\n\n'}
              • Delivery Estimates: Typically 3–8 business days (longer for remote PIN codes) via third-party carriers. Timelines are approximate and not liable for courier, weather, or force majeure delays.{'\n\n'}
              • Shipping & RTO: Applicable shipping/handling fees appear at checkout; heavy or liquid agri-inputs may require prepaid confirmation. Undelivered/refused orders (RTO) may incur logistics deductions.{'\n\n'}
              • Claims: Any transit issue must be reported within 24 hours with a continuous, unedited unboxing video, subject to verification and company discretion.{'\n\n'}
              • Support: farmskingindia@gmail.com • +91 95776-22000 • Regd. Office: C/o BALDEV SINGH, VILLAGE BOOH, Kapurthala, Punjab - 144601.
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  rootDay: { backgroundColor: '#f8fafc' },
  rootNight: { backgroundColor: '#040a17' },
  scrollContent: { paddingTop: 32, paddingBottom: 60 },
  scrollContentMobile: { paddingTop: 20, paddingBottom: 80 },
  container: { width: '92%', maxWidth: 880, alignSelf: 'center', gap: 16 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontFamily: FONT.bold, color: '#059669' },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, borderWidth: 1, borderColor: '#e2e8f0', gap: 10 },
  title: { fontSize: 22, fontFamily: FONT.extraBold, color: '#0f172a' },
  sub: { fontSize: 12, fontFamily: FONT.bold, color: '#059669' },
  body: { fontSize: 14, fontFamily: FONT.regular, color: '#334155', lineHeight: 22 },
});

