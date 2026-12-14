import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Animated,
  Easing,
  ImageSourcePropType,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FONT, RADIUS, premiumShadow } from '@/constants/theme';

const ROSE_THUMB = require('@/assets/images/gardener_rose_thumb.jpg');
const KITCHEN_THUMB = require('@/assets/images/gardener_kitchen_thumb.jpg');
const PALM_THUMB = require('@/assets/images/gardener_palm_thumb.jpg');
const BABY_PLANT_THUMB = require('@/assets/images/gardener_baby_plant.jpg');

interface Props {
  isDark: boolean;
  titleColor: string;
  onTap?: () => void;
}

/**
 * Backup ("design1"): 4D Animated Plant Growth Progression Banner
 * Includes 3D perspective tilt, floating levitation, glowing halo pulse,
 * holographic shimmer sweep, and interactive stage tap + care tip pill.
 */
export const GardenGrowthBannerDesign1: React.FC<Props> = ({ isDark, titleColor, onTap }) => {
  const [activeGrowthStage, setActiveGrowthStage] = useState<number>(0);

  const growthFloatAnim = useRef(new Animated.Value(0)).current;
  const growthPulseAnim = useRef(new Animated.Value(0)).current;
  const growthShimmerAnim = useRef(new Animated.Value(0)).current;
  const stageScaleAnims = useRef([
    new Animated.Value(1),
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(growthFloatAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(growthFloatAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const pulseLoop = Animated.loop(
      Animated.timing(growthPulseAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    const shimmerLoop = Animated.loop(
      Animated.timing(growthShimmerAnim, {
        toValue: 1,
        duration: 2800,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    floatLoop.start();
    pulseLoop.start();
    shimmerLoop.start();
    const cycleTimer = setInterval(() => {
      setActiveGrowthStage((prev) => (prev + 1) % 4);
    }, 2400);
    return () => {
      floatLoop.stop();
      pulseLoop.stop();
      shimmerLoop.stop();
      clearInterval(cycleTimer);
    };
  }, [growthFloatAnim, growthPulseAnim, growthShimmerAnim]);

  useEffect(() => {
    Animated.parallel(
      stageScaleAnims.map((anim, idx) =>
        Animated.spring(anim, {
          toValue: idx === activeGrowthStage ? 1 : 0,
          friction: 6,
          tension: 90,
          useNativeDriver: true,
        }),
      ),
    ).start();
  }, [activeGrowthStage, stageScaleAnims]);

  const stages: Array<{
    num: string;
    title: string;
    sub: string;
    tip: string;
    bg: string;
    border: string;
    badge: string;
    subColor: string;
    img: ImageSourcePropType;
  }> = [
    {
      num: '1',
      title: 'Day 1',
      sub: 'Germination',
      tip: 'Day 1: Keep soil moist & gentle misting',
      bg: isDark ? 'rgba(22,163,74,0.26)' : '#dcfce7',
      border: '#22c55e',
      badge: '#16a34a',
      subColor: isDark ? '#86efac' : '#15803d',
      img: BABY_PLANT_THUMB,
    },
    {
      num: '2',
      title: 'Week 1',
      sub: 'Growth',
      tip: 'Week 1: Morning sunlight & root boost',
      bg: isDark ? 'rgba(37,99,235,0.26)' : '#eff6ff',
      border: '#60a5fa',
      badge: '#2563eb',
      subColor: isDark ? '#93c5fd' : '#1d4ed8',
      img: KITCHEN_THUMB,
    },
    {
      num: '3',
      title: 'Week 2',
      sub: 'Healthy',
      tip: 'Week 2: Organic vermicompost feed',
      bg: isDark ? 'rgba(234,88,12,0.26)' : '#fff7ed',
      border: '#fb923c',
      badge: '#ea580c',
      subColor: isDark ? '#fdba74' : '#c2410c',
      img: PALM_THUMB,
    },
    {
      num: '4',
      title: 'Mature',
      sub: 'Blooming',
      tip: 'Mature: Healthy blooms & regular care',
      bg: isDark ? 'rgba(147,51,234,0.26)' : '#faf5ff',
      border: '#c084fc',
      badge: '#9333ea',
      subColor: isDark ? '#d8b4fe' : '#7e22ce',
      img: ROSE_THUMB,
    },
  ];

  return (
    <LinearGradient
      colors={isDark ? ['rgba(22,163,74,0.22)', 'rgba(15,23,42,0.92)'] : ['#ecfccb', '#f0fdf4', '#dcfce7']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        {
          borderRadius: 18,
          borderWidth: 1.2,
          borderColor: isDark ? 'rgba(74,222,128,0.38)' : '#86efac',
          paddingVertical: 11,
          paddingHorizontal: 8,
          marginBottom: 10,
          overflow: 'hidden',
          position: 'relative',
        },
        premiumShadow('#16a34a', 'sm'),
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: 90,
          backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)',
          transform: [
            {
              translateX: growthShimmerAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [-120, 480],
              }),
            },
            { skewX: '-22deg' },
          ],
        }}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {stages.map((stage, idx, arr) => {
          const isStageActive = idx === activeGrowthStage;
          const focusAnim = stageScaleAnims[idx];
          const cardScale = focusAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.05] });
          const cardLift = Animated.add(
            focusAnim.interpolate({ inputRange: [0, 1], outputRange: [1, -4] }),
            isStageActive
              ? growthFloatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -3] })
              : 0,
          );
          const tiltDeg = focusAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [idx % 2 === 0 ? '-3deg' : '3deg', '0deg'],
          });
          const pulseScale = growthPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.32] });
          const pulseOpacity = growthPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0] });

          return (
            <React.Fragment key={stage.num}>
              <Animated.View
                style={{
                  flex: 1,
                  minWidth: 0,
                  transform: [
                    { perspective: 700 },
                    { translateY: cardLift },
                    { scale: cardScale },
                    { rotateY: tiltDeg },
                  ],
                }}
              >
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => {
                    onTap?.();
                    setActiveGrowthStage(idx);
                  }}
                  style={[
                    {
                      backgroundColor: stage.bg,
                      borderWidth: isStageActive ? 1.8 : 1.1,
                      borderColor: stage.border,
                      borderRadius: 14,
                      paddingVertical: 7,
                      paddingHorizontal: 3,
                      alignItems: 'center',
                    },
                    isStageActive ? premiumShadow(stage.badge, 'sm') : undefined,
                  ]}
                >
                  <View style={{ position: 'relative', marginBottom: 4, alignItems: 'center', justifyContent: 'center' }}>
                    {isStageActive ? (
                      <Animated.View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          width: 40,
                          height: 40,
                          borderRadius: 20,
                          borderWidth: 2,
                          borderColor: stage.badge,
                          opacity: pulseOpacity,
                          transform: [{ scale: pulseScale }],
                        }}
                      />
                    ) : null}
                    <Image
                      source={stage.img}
                      style={{
                        width: 39,
                        height: 39,
                        borderRadius: 19.5,
                        borderWidth: 1.8,
                        borderColor: stage.border,
                      }}
                    />
                    <View
                      style={{
                        position: 'absolute',
                        left: -5,
                        top: -3,
                        width: 17,
                        height: 17,
                        borderRadius: 8.5,
                        backgroundColor: stage.badge,
                        borderWidth: 1.5,
                        borderColor: '#ffffff',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 9, fontFamily: FONT.extraBold, color: '#ffffff' }}>
                        {stage.num}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 10.5, fontFamily: FONT.extraBold, color: titleColor }} numberOfLines={1}>
                    {stage.title}
                  </Text>
                  <Text style={{ fontSize: 9, fontFamily: FONT.bold, color: stage.subColor }} numberOfLines={1}>
                    {stage.sub}
                  </Text>
                </TouchableOpacity>
              </Animated.View>

              {idx < arr.length - 1 ? (
                <Animated.View
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 8,
                    backgroundColor: idx === activeGrowthStage ? '#16a34a' : isDark ? '#1e293b' : '#ffffff',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginHorizontal: -4,
                    zIndex: 3,
                    borderWidth: 1,
                    borderColor: idx === activeGrowthStage ? '#16a34a' : isDark ? '#334155' : '#dcfce7',
                    transform: [
                      {
                        scale:
                          idx === activeGrowthStage
                            ? growthFloatAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] })
                            : 1,
                      },
                    ],
                  }}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={10}
                    color={idx === activeGrowthStage ? '#ffffff' : '#16a34a'}
                  />
                </Animated.View>
              ) : null}
            </React.Fragment>
          );
        })}
      </View>

      <View
        style={{
          marginTop: 8,
          alignSelf: 'center',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          backgroundColor: isDark ? 'rgba(15,23,42,0.65)' : 'rgba(255,255,255,0.82)',
          paddingHorizontal: 10,
          paddingVertical: 3,
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: isDark ? 'rgba(74,222,128,0.25)' : '#bbf7d0',
        }}
      >
        <Ionicons name="sparkles" size={11} color="#16a34a" />
        <Text style={{ fontSize: 10.5, fontFamily: FONT.bold, color: isDark ? '#bbf7d0' : '#166534' }} numberOfLines={1}>
          {stages[activeGrowthStage].tip}
        </Text>
      </View>
    </LinearGradient>
  );
};
