import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Lock } from 'lucide-react-native';

import { Exercise } from '../data/exercises';
import { colors, radius, spacing } from '../theme';
import { Badge, TierBadge } from './ui';

export function ExerciseRow({
  exercise,
  onPress,
  locked,
  completed,
  subtitle,
}: {
  exercise: Exercise;
  onPress?: () => void;
  locked?: boolean;
  completed?: boolean;
  subtitle?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.levelBox}>
        <Text style={styles.levelText}>{exercise.level}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {exercise.name}
        </Text>
        <View style={styles.metaRow}>
          <TierBadge tier={exercise.difficulty_tier} />
          <Badge
            label={`${exercise.base_xp} XP`}
            tone={completed ? 'accent' : 'neutral'}
            small
          />
          {exercise.equipment_required.map((item) => (
            <Badge key={item} label={item.replace('_', ' ')} small />
          ))}
        </View>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {locked ? (
        <Lock size={18} color={colors.textFaint} />
      ) : (
        <ChevronRight size={18} color={colors.textFaint} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
    minHeight: 64,
  },
  pressed: {
    opacity: 0.65,
  },
  levelBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelText: {
    color: colors.text,
    fontWeight: '800',
    fontSize: 14,
  },
  info: {
    flex: 1,
    gap: 4,
  },
  name: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  subtitle: {
    color: colors.textFaint,
    fontSize: 12,
  },
});
