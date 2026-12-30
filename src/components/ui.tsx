import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextProps,
  View,
  ViewStyle,
} from 'react-native';

import { colors, radius, spacing, tierColors } from '../theme';

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionTitleRow}>
      <View style={styles.sectionTitleText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  small,
}: {
  label: string;
  tone?: 'neutral' | 'accent' | 'danger' | 'warn' | 'info';
  small?: boolean;
}) {
  const toneMap = {
    neutral: { bg: colors.cardAlt, fg: colors.textMuted },
    accent: { bg: colors.accentDim, fg: colors.accent },
    danger: { bg: colors.dangerDim, fg: colors.danger },
    warn: { bg: colors.warnDim, fg: colors.warn },
    info: { bg: colors.infoDim, fg: colors.info },
  } as const;
  const toneStyle = toneMap[tone];
  return (
    <View
      style={[
        styles.badge,
        small && styles.badgeSmall,
        { backgroundColor: toneStyle.bg },
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          small && styles.badgeTextSmall,
          { color: toneStyle.fg },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function TierBadge({ tier }: { tier: string }) {
  const color = tierColors[tier] ?? colors.textMuted;
  return (
    <View style={[styles.tierBadge, { borderColor: color }]}>
      <Text style={[styles.tierText, { color }]}>{tier.toUpperCase()}</Text>
    </View>
  );
}

export function ProgressBar({
  value,
  tint = colors.accent,
  height = 8,
}: {
  value: number;
  tint?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <View style={[styles.progressTrack, { height, borderRadius: height / 2 }]}>
      <View
        style={[
          styles.progressFill,
          {
            width: `${clamped * 100}%`,
            backgroundColor: tint,
            borderRadius: height / 2,
          },
        ]}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  tone = 'accent',
  icon,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  tone?: 'accent' | 'ghost' | 'danger';
  icon?: React.ReactNode;
}) {
  const toneStyle =
    tone === 'accent'
      ? { bg: colors.accent, fg: '#052E16', border: colors.accent }
      : tone === 'danger'
        ? { bg: 'transparent', fg: colors.danger, border: colors.danger }
        : { bg: colors.cardAlt, fg: colors.text, border: colors.border };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: toneStyle.bg, borderColor: toneStyle.border },
        pressed && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      {icon}
      <Text style={[styles.buttonText, { color: toneStyle.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  tone,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  tone?: 'accent' | 'danger' | 'warn' | 'info' | 'neutral' | string;
}) {
  const activeColor =
    tone === 'accent'
      ? colors.accent
      : tone === 'danger'
        ? colors.danger
        : tone === 'warn'
          ? colors.warn
          : tone === 'info'
            ? colors.info
            : tone === 'neutral'
              ? colors.textMuted
              : (tone ?? colors.accent);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: activeColor + '22', borderColor: activeColor }
          : { backgroundColor: colors.cardAlt, borderColor: colors.border },
        pressed && styles.buttonPressed,
      ]}
    >
      <Text
        style={[
          styles.chipText,
          { color: selected ? activeColor : colors.textMuted },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function BodyText(props: TextProps) {
  return <Text {...props} style={[styles.body, props.style]} />;
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.centered}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.mutedText}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <View style={styles.centered}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.mutedText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginTop: spacing.lg,
  },
  sectionTitleText: {
    flex: 1,
    paddingRight: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  sectionSubtitle: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  badgeSmall: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  badgeTextSmall: {
    fontSize: 10,
  },
  tierBadge: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  tierText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  progressTrack: {
    backgroundColor: colors.cardAlt,
    overflow: 'hidden',
    width: '100%',
  },
  progressFill: {
    height: '100%',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  buttonPressed: {
    opacity: 0.7,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  body: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  mutedText: {
    color: colors.textFaint,
    fontSize: 13,
    textAlign: 'center',
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
});
