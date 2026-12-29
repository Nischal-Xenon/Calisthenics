import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Check, HeartPulse, Ruler, ShieldAlert, Weight } from 'lucide-react-native';

import { Badge, Card, PrimaryButton, SectionTitle } from '../../src/components/ui';
import { CONTRAINDICATION_TAGS, ContraindicationTag } from '../../src/data/exercises';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { profile, updateProfile, togglePainTag, progress, resetProgress } = useAppState();
  const [ageInput, setAgeInput] = useState(profile.age?.toString() ?? '');
  const [heightInput, setHeightInput] = useState(profile.heightCm?.toString() ?? '');
  const [weightInput, setWeightInput] = useState(profile.weightKg?.toString() ?? '');

  const bmi = useMemo(() => {
    if (!profile.heightCm || !profile.weightKg) return null;
    const meters = profile.heightCm / 100;
    return profile.weightKg / (meters * meters);
  }, [profile.heightCm, profile.weightKg]);

  const bmiLabel =
    bmi === null
      ? '—'
      : bmi < 18.5
        ? 'Underweight'
        : bmi < 25
          ? 'Healthy'
          : bmi < 30
            ? 'Overweight'
            : 'Obese';

  const commitNumbers = () => {
    const age = Number(ageInput);
    const height = Number(heightInput);
    const weight = Number(weightInput);
    updateProfile({
      age: Number.isFinite(age) && age > 0 ? age : null,
      heightCm: Number.isFinite(height) && height > 0 ? height : null,
      weightKg: Number.isFinite(weight) && weight > 0 ? weight : null,
    });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>ATHLETE PROFILE</Text>
        <Text style={styles.title}>Profile</Text>

        <SectionTitle title="Biometrics" />
        <Card style={styles.card}>
          <Field
            icon={<Ruler size={16} color={colors.textFaint} />}
            label="Age"
            value={ageInput}
            onChangeText={setAgeInput}
            placeholder="18"
            keyboardType="number-pad"
          />
          <Field
            icon={<Activity size={16} color={colors.textFaint} />}
            label="Height (cm)"
            value={heightInput}
            onChangeText={setHeightInput}
            placeholder="175"
            keyboardType="number-pad"
          />
          <Field
            icon={<Weight size={16} color={colors.textFaint} />}
            label="Weight (kg)"
            value={weightInput}
            onChangeText={setWeightInput}
            placeholder="70"
            keyboardType="number-pad"
          />
          <PrimaryButton label="Save biometrics" onPress={commitNumbers} />
          {bmi !== null ? (
            <View style={styles.bmiRow}>
              <Text style={styles.bmiLabel}>BMI</Text>
              <Badge
                label={`${bmi.toFixed(1)} · ${bmiLabel}`}
                tone={bmi >= 18.5 && bmi < 25 ? 'accent' : 'warn'}
                small
              />
            </View>
          ) : null}
        </Card>

        <SectionTitle title="PAR-Q+ Readiness" />
        <Card style={styles.card}>
          <View style={styles.row}>
            <HeartPulse size={18} color={colors.info} />
            <Text style={styles.rowText}>
              {profile.parQPlusCompleted
                ? 'PAR-Q+ questionnaire completed'
                : 'PAR-Q+ questionnaire not completed yet'}
            </Text>
          </View>
          <PrimaryButton
            label={profile.parQPlusCompleted ? 'Retake PAR-Q+' : 'Complete PAR-Q+'}
            tone="ghost"
            onPress={() => updateProfile({ parQPlusCompleted: !profile.parQPlusCompleted })}
          />
        </Card>

        <SectionTitle title="Age Safety Mode" />
        <Card style={styles.card}>
          <View style={styles.row}>
            <ShieldAlert
              size={18}
              color={profile.under18Mode ? colors.warn : colors.textFaint}
            />
            <Text style={styles.rowText}>
              {profile.under18Mode
                ? 'Under-18 mode active — only age-safe exercises are surfaced.'
                : 'Adult mode. Set your age to enable under-18 filtering.'}
            </Text>
          </View>
          <View style={styles.badgeRow}>
            <Badge
              label={profile.under18Mode ? 'UNDER 18' : '18+'}
              tone={profile.under18Mode ? 'warn' : 'neutral'}
            />
          </View>
        </Card>

        <SectionTitle title="Active Pain & Limitations" />
        <Card style={styles.card}>
          <Text style={styles.helpText}>
            Tag any pain so the app swaps in joint-friendly alternatives automatically.
          </Text>
          <View style={styles.tagWrap}>
            {CONTRAINDICATION_TAGS.map((tag) => {
              const active = profile.activePainTags.includes(tag);
              return (
                <Pressable
                  key={tag}
                  onPress={() => togglePainTag(tag as ContraindicationTag)}
                  style={[
                    styles.tag,
                    active && styles.tagActive,
                  ]}
                >
                  {active ? <Check size={13} color={colors.warn} /> : null}
                  <Text style={[styles.tagText, active && styles.tagTextActive]}>
                    {tag.replace(/_/g, ' ')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <SectionTitle title="Progress Snapshot" />
        <Card style={styles.card}>
          <View style={styles.statRow}>
            <Stat label="Total XP" value={String(progress.totalXp)} />
            <Stat label="Current streak" value={`${progress.currentStreak}d`} />
            <Stat
              label="Mastered"
              value={String(Object.values(progress.exerciseProgress).filter((p) => p.mastered).length)}
            />
          </View>
          <PrimaryButton label="Reset progress" tone="danger" onPress={resetProgress} />
        </Card>
      </ScrollView>
    </View>
  );
}

function Field({
  icon,
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  keyboardType?: 'number-pad' | 'default';
}) {
  return (
    <View style={styles.fieldRow}>
      {icon}
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        keyboardType={keyboardType ?? 'default'}
        style={styles.fieldInput}
      />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: spacing.lg,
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
    marginTop: 2,
  },
  card: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowText: {
    color: colors.text,
    fontSize: 14,
    flex: 1,
    lineHeight: 20,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 14,
    flex: 1,
  },
  fieldInput: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
    minWidth: 60,
    textAlign: 'right',
    paddingVertical: spacing.sm,
  },
  bmiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  bmiLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  helpText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  badgeRow: {
    flexDirection: 'row',
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
  },
  tagActive: {
    borderColor: colors.warn,
    backgroundColor: colors.warnDim,
  },
  tagText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  tagTextActive: {
    color: colors.warn,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stat: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    color: colors.textFaint,
    fontSize: 11,
    marginTop: 2,
  },
});
