import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SPACING, FONT_SIZE } from '../constants';

/** Blue gradient header with a back button above its content. */
export const ScreenHeader: React.FC<{ onBack: () => void; children?: React.ReactNode }> = ({ onBack, children }) => (
  <LinearGradient colors={[COLORS.primaryDark, COLORS.primary, COLORS.primaryLight]} style={styles.header}>
    <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button">
      <Text style={styles.backText}>{'< Back'}</Text>
    </TouchableOpacity>
    {children}
  </LinearGradient>
);

const styles = StyleSheet.create({
  header: {
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
  },
  back: {
    marginBottom: SPACING.md,
  },
  backText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    opacity: 0.9,
  },
});
