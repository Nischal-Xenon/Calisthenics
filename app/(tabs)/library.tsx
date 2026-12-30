import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search } from 'lucide-react-native';

import { ExerciseRow } from '../../src/components/ExerciseRow';
import { Chip, EmptyState } from '../../src/components/ui';
import {
  Equipment,
  EQUIPMENT_OPTIONS,
  Exercise,
  getActiveExercises,
  getExercisesByPattern,
  MOVEMENT_PATTERNS,
  MovementPattern,
  TRACK_LABELS,
} from '../../src/data/exercises';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { progress } = useAppState();
  const [query, setQuery] = useState('');
  const [pattern, setPattern] = useState<MovementPattern | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);

  const results = useMemo(() => {
    let list: Exercise[] = getActiveExercises();
    if (pattern) {
      list = getExercisesByPattern(pattern);
    }
    if (equipment) {
      list = list.filter((exercise) => exercise.equipment_required.includes(equipment));
    }
    const needle = query.trim().toLowerCase();
    if (needle) {
      list = list.filter((exercise) => {
        const haystack = [
          exercise.name,
          exercise.movement_pattern,
          exercise.difficulty_tier,
          ...exercise.primary_muscles,
          ...exercise.secondary_muscles,
          ...exercise.equipment_required,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      });
    }
    return list;
  }, [pattern, equipment, query]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>EXERCISE DATABASE</Text>
        <Text style={styles.title}>Library</Text>
        <Text style={styles.subtitle}>
          {getActiveExercises().length} exercises across {MOVEMENT_PATTERNS.length} movement patterns.
        </Text>

        <View style={styles.searchBox}>
          <Search size={16} color={colors.textFaint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search exercises, muscles, equipment"
            placeholderTextColor={colors.textFaint}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
        </View>

        <ScrollRow>
          {MOVEMENT_PATTERNS.map((item) => (
            <Chip
              key={item}
              label={TRACK_LABELS[item]}
              selected={pattern === item}
              onPress={() => setPattern(pattern === item ? null : item)}
            />
          ))}
        </ScrollRow>

        <ScrollRow>
          {EQUIPMENT_OPTIONS.map((item) => (
            <Chip
              key={item}
              label={item.replace('_', ' ')}
              selected={equipment === item}
              tone={colors.info}
              onPress={() => setEquipment(equipment === item ? null : item)}
            />
          ))}
        </ScrollRow>
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.exercise_id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 120 }]}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            title="No exercises found"
            message="Try a different search term or clear the filters."
          />
        }
        renderItem={({ item }) => (
          <ExerciseRow
            exercise={item}
            completed={progress.exerciseProgress[item.exercise_id]?.mastered}
            onPress={() => router.push(`/exercise/${item.exercise_id}`)}
            subtitle={`${item.mastery_criteria.sets} sets × ${item.mastery_criteria.reps ?? 'hold'} · ${item.mastery_criteria.tempo}`}
          />
        )}
      />
    </View>
  );
}

function ScrollRow({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.chipRow}>
      <View style={styles.chipInner}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    paddingVertical: spacing.sm,
  },
  chipRow: {
    marginHorizontal: -spacing.lg,
  },
  chipInner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
});
