import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Animated,
  Easing,
  Platform,
} from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { COLORS, MOTION } from '../theme/tokens';

const PROGRESS_BAR_WIDTH = 180;
const LOGO_READY_FALLBACK_MS = 800;
const UGM_LOGO = require('../../assets/ugm-logo.png');

export interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const reducedMotion = useReducedMotion();
  const [logoReady, setLogoReady] = useState(false);
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(reducedMotion ? 1 : 0.88)).current;
  const logoOpacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const loadingProgress = useRef(new Animated.Value(0)).current;

  const handleLogoLoadEnd = useCallback(() => {
    setLogoReady(true);
  }, []);

  // Pengaman agar splash tidak pernah macet apabila onLoadEnd gagal terpanggil
  useEffect(() => {
    if (logoReady) return;
    const fallbackTimer = setTimeout(() => {
      setLogoReady(true);
    }, LOGO_READY_FALLBACK_MS);
    return () => clearTimeout(fallbackTimer);
  }, [logoReady]);

  useEffect(() => {
    if (!logoReady) return;

    containerOpacity.setValue(1);

    let enterAnim: Animated.CompositeAnimation | null = null;
    if (reducedMotion) {
      logoScale.setValue(1);
      logoOpacity.setValue(1);
    } else {
      enterAnim = Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          ...MOTION.spring,
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: MOTION.slow,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      enterAnim.start();
    }

    const progressAnim = Animated.timing(loadingProgress, {
      toValue: 1,
      duration: reducedMotion ? 900 : 1800,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    });
    progressAnim.start();

    let exitAnim: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      exitAnim = Animated.timing(containerOpacity, {
        toValue: 0,
        duration: reducedMotion ? 150 : 350,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      });
      exitAnim.start(({ finished }) => {
        if (finished) {
          onFinish();
        }
      });
    }, reducedMotion ? 1500 : 2100);

    return () => {
      clearTimeout(timer);
      enterAnim?.stop();
      progressAnim.stop();
      exitAnim?.stop();
    };
  }, [containerOpacity, logoScale, logoOpacity, loadingProgress, logoReady, onFinish, reducedMotion]);

  // Native-driver left-anchored progress bar (tanpa layout reflow di JS thread)
  const progressScaleX = loadingProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.001, 1],
  });
  const progressTranslateX = loadingProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-PROGRESS_BAR_WIDTH / 2, 0],
  });

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
      {/* Area Tengah: Logo & Brand Identitas SV UGM */}
      <View style={styles.content}>
        <Animated.View
          style={[
            styles.logoContainer,
            {
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <View style={styles.logoCircle}>
            <Image
              source={UGM_LOGO}
              style={{ width: 86, height: 86 }}
              resizeMode="contain"
              fadeDuration={0}
              onLoadEnd={handleLogoLoadEnd}
              accessibilityLabel="Lambang UGM"
            />
          </View>
        </Animated.View>

        <Animated.View style={{ opacity: logoOpacity, alignItems: 'center' }}>
          <Text style={styles.title}>SI-POTA</Text>
          <Text style={styles.versionBadge}>v1.0 • Mobile Edition</Text>
          <Text style={styles.subtitle}>
            Sistem Informasi Pemantauan Tangki Air
          </Text>
          <Text style={styles.hospitalName}>
            Sekolah Vokasi Universitas Gadjah Mada
          </Text>
        </Animated.View>
      </View>

      {/* Area Bawah: Loading Indicator & Copyright */}
      <View style={styles.footer}>
        <View style={styles.progressBarBackground}>
          <Animated.View
            style={[
              styles.progressBarFill,
              {
                transform: [
                  { translateX: progressTranslateX },
                  { scaleX: progressScaleX },
                ],
              },
            ]}
          />
        </View>
        <Text style={styles.loadingText}>Menyiapkan sistem telemetri...</Text>
        <Text style={styles.copyrightText}>
          Work Package 4 (WP-4) • SV UGM © 2026
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.primary,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    zIndex: 99999,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoContainer: {
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 2,
    borderColor: COLORS.accentBright,
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 0,
      },
    }),
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.textOnPrimary,
    letterSpacing: 2,
    textAlign: 'center',
  },
  versionBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.accent,
    backgroundColor: 'rgba(254, 203, 40, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    marginTop: 6,
    overflow: 'hidden',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 14,
    textAlign: 'center',
    fontWeight: '500',
  },
  hospitalName: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.65)',
    marginTop: 4,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    paddingBottom: 12,
  },
  progressBarBackground: {
    width: PROGRESS_BAR_WIDTH,
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressBarFill: {
    width: PROGRESS_BAR_WIDTH,
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 2,
  },
  loadingText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.72)',
    marginBottom: 16,
    letterSpacing: 0.3,
  },
  copyrightText: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.45)',
    letterSpacing: 0.2,
  },
});
