import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ruler, Sparkles, X } from 'lucide-react-native';

import { PrimaryButton } from './ui';
import {
  computeCalibratedStepLengthCm,
  defaultStepLengthCm,
  effectiveStepLengthCm,
} from '../lib/steps';
import { colors, radius, spacing } from '../theme';

type Mode = 'steps_over_distance' | 'distance_over_steps';

export interface StrideCalibrationModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (cm: number | null) => void;
  heightCm: number | null;
  sex: 'male' | 'female' | 'neutral' | null;
  currentCalibrationCm: number | null;
}

/**
 * Lets the athlete calibrate their own step length.
 *
 * Two equivalent methods are offered:
 *  1. walk a known number of steps and enter the distance you covered;
 *  2. walk a known distance (e.g. 20 m) and count the steps.
 */
export function StrideCalibrationModal({
  visible,
  onClose,
  onSave,
  heightCm,
  sex,
  currentCalibrationCm,
}: StrideCalibrationModalProps) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('steps_over_distance');
  const [steps, setSteps] = useState('');
  const [distance, setDistance] = useState('');

  const defaultLength = useMemo(
    () => defaultStepLengthCm(heightCm, sex),
    [heightCm, sex]
  );

  const effective = useMemo(
    () =>
      effectiveStepLengthCm({
        heightCm,
        sex,
        calibratedStepLengthCm: currentCalibrationCm,
      }),
    [heightCm, sex, currentCalibrationCm]
  );

  const computed = useMemo(
    () =>
      computeCalibratedStepLengthCm(
        Number.parseFloat(steps),
        Number.parseFloat(distance)
      ),
    [steps, distance]
  );

  const reset = () => {
    setSteps('');
    setDistance('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const save = () => {
    if (computed === null) return;
    onSave(computed);
    reset();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>Calibrate My Stride</Text>
              <Text style={styles.subtitle}>
                A personal step length makes distance estimates accurate.
              </Text>
            </View>
            <Pressable onPress={close} hitSlop={12}>
              <X size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <View style={styles.currentRow}>
            <Ruler size={16} color={colors.textFaint} />
            <Text style={styles.currentText}>
              Current step length:{' '}
              <Text style={styles.currentValue}>
                {effective !== null ? `${effective.toFixed(1)} cm` : 'unknown (add your height)'}
              </Text>
            </Text>
          </View>
          {defaultLength !== null ? (
            <Text style={styles.helpText}>
              Height default: {defaultLength.toFixed(1)} cm per step.
            </Text>
          ) : null}

          <View style={styles.modeRow}>
            <Pressable
              onPress={() => setMode('steps_over_distance')}
              style={[styles.modeChip, mode === 'steps_over_distance' && styles.modeChipActive]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.modeChipText,
                  mode === 'steps_over_distance' && styles.modeChipTextActive,
                ]}
              >
                I count 10 steps
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMode('distance_over_steps')}
              style={[styles.modeChip, mode === 'distance_over_steps' && styles.modeChipActive]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.modeChipText,
                  mode === 'distance_over_steps' && styles.modeChipTextActive,
                ]}
              >
                I walk 20 m
              </Text>
            </Pressable>
          </View>

          <View style={styles.fieldRow}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Steps taken</Text>
              <TextInput
                value={steps}
                onChangeText={(next) => setSteps(next.replace(/[^0-9.]/g, ''))}
                placeholder={mode === 'steps_over_distance' ? '10' : '40'}
                placeholderTextColor={colors.textFaint}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Distance (m)</Text>
              <TextInput
                value={distance}
                onChangeText={(next) => setDistance(next.replace(/[^0-9.]/g, ''))}
                placeholder={mode === 'steps_over_distance' ? '7.5' : '20'}
                placeholderTextColor={colors.textFaint}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.resultRow}>
            <Sparkles size={16} color={colors.accent} />
            <Text style={styles.resultText}>
              {computed !== null
                ? `Calibrated step length: ${computed.toFixed(1)} cm`
                : 'Enter a plausible step count and distance to calibrate.'}
            </Text>
          </View>

          <PrimaryButton
            label="Save calibration"
            onPress={save}
            disabled={computed === null}
          />

          {currentCalibrationCm !== null ? (
            <Pressable
              onPress={() => {
                onSave(null);
                reset();
                onClose();
              }}
              style={styles.resetButton}
              accessibilityRole="button"
            >
              <Text style={styles.resetText}>Reset to height default</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headerText: { flex: 1, paddingRight: spacing.md },
  title: { color: colors.text, fontSize: 19, fontWeight: '800' },
  subtitle: { color: colors.textMuted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  currentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  currentText: { color: colors.textMuted, fontSize: 13, flex: 1 },
  currentValue: { color: colors.text, fontWeight: '700' },
  helpText: { color: colors.textFaint, fontSize: 11 },
  modeRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  modeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
  },
  modeChipActive: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  modeChipText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  modeChipTextActive: { color: colors.accent },
  fieldRow: { flexDirection: 'row', gap: spacing.md },
  field: { flex: 1 },
  fieldLabel: { color: colors.textFaint, fontSize: 11, fontWeight: '700', marginBottom: 5 },
  input: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  resultText: { color: colors.textMuted, fontSize: 12, flex: 1, lineHeight: 17 },
  resetButton: { alignItems: 'center', paddingVertical: spacing.sm },
  resetText: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
});
