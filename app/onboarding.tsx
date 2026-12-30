import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  MapPin,
  ShieldAlert,
} from 'lucide-react-native';

import { colors, radius, spacing } from '../src/theme';
import {
  Badge,
  Card,
  Chip,
  LoadingState,
  PrimaryButton,
  SectionTitle,
} from '../src/components/ui';
import { PickerOption, SearchablePicker } from '../src/components/SearchablePicker';
import {
  COUNTRIES,
  countryFlag,
  getCountry,
  searchCountries,
} from '../src/data/countries';
import {
  formatUtcOffset,
  getCountryForTimezone,
  getDeviceTimezone,
  getTimezoneOffsetMinutes,
  listTimezones,
  searchTimezones,
} from '../src/data/timezones';
import {
  ContraindicationTag,
  EQUIPMENT_OPTIONS,
  Equipment,
} from '../src/data/exercises';
import {
  GOALS,
  Sex,
  UnitSystem,
  UserProfile,
} from '../src/lib/progress';
import { useAppState } from '../src/state/AppState';

type Step = 0 | 1 | 2 | 3;

const STEP_TITLES = ['Profile', 'Health & Safety', 'Equipment & Pain', 'Your Aim'];

const PAR_Q_QUESTIONS: { key: string; question: string }[] = [
  {
    key: 'heart_condition',
    question:
      'Has a doctor ever told you that you have a heart condition and should only do physical activity recommended by a doctor?',
  },
  {
    key: 'chest_discomfort',
    question:
      'Do you feel pain in your chest when you do physical activity, or have you ever had to stop in the middle of an activity because of chest pain?',
  },
  {
    key: 'dizziness_balance',
    question:
      'Do you feel dizzy or have you ever lost your balance while doing physical activity?',
  },
  {
    key: 'chronic_condition',
    question:
      'Do you have any chronic medical conditions (e.g. diabetes, asthma, high blood pressure, joint or bone problems) that limit your physical activity?',
  },
  {
    key: 'prescription_meds',
    question: 'Do you take any prescription medication that limits your physical activity?',
  },
  {
    key: 'musculoskeletal',
    question:
      'Do you have any current or past musculoskeletal problems (wrist, shoulder, back, knee, elbow) that limit your physical activity?',
  },
  {
    key: 'medical_supervision',
    question:
      'Do you need medical supervision to exercise, or have you been told not to exercise without it?',
  },
];

const EQUIPMENT_LABELS: Record<Equipment, string> = {
  none: 'No equipment',
  wall: 'Wall',
  elevated_surface: 'Elevated surface',
  pullup_bar: 'Pull-up bar',
  parallel_bars: 'Parallel bars',
  rings: 'Rings',
  resistance_band: 'Resistance band',
};

const PAIN_LABELS: Record<ContraindicationTag, string> = {
  wrist_pain: 'Wrist pain',
  shoulder_impingement: 'Shoulder impingement',
  lower_back_pain: 'Lower back pain',
  knee_pain: 'Knee pain',
  elbow_tendonitis: 'Elbow tendonitis',
  hypertension_inversion: 'Hypertension / inversion limits',
};

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { hydrated, profile, completeOnboarding } = useAppState();

  const [step, setStep] = useState<Step>(0);
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const scrollRef = useRef<ScrollView>(null);

  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [timezonePickerOpen, setTimezonePickerOpen] = useState(false);
  const [localeNotice, setLocaleNotice] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const countryOptions = useMemo<PickerOption[]>(
    () =>
      COUNTRIES.map((country) => ({
        id: country.code,
        title: country.name,
        leading: countryFlag(country.code),
        trailing: country.code,
      })),
    []
  );

  const timezoneOptions = useMemo<PickerOption[]>(
    () =>
      listTimezones().map((option) => ({
        id: option.id,
        title: option.label,
        subtitle: option.id === 'UTC' ? 'UTC' : option.id,
        trailing: formatUtcOffset(option.offsetMinutes),
      })),
    []
  );

  const selectedCountry = draft.countryCode ? getCountry(draft.countryCode) : undefined;

  const timezoneOffsetLabel = useMemo(() => {
    if (!draft.timezone) return null;
    try {
      return formatUtcOffset(getTimezoneOffsetMinutes(draft.timezone));
    } catch {
      return null;
    }
  }, [draft.timezone]);

  const isUnder18 = draft.age !== null && draft.age < 18;
  const redFlag = useMemo(
    () => PAR_Q_QUESTIONS.some((question) => draft.parQPlusAnswers[question.key] === true),
    [draft.parQPlusAnswers]
  );

  const patch = useCallback((update: Partial<UserProfile>) => {
    setDraft((current) => {
      const next = { ...current, ...update };
      if (next.age !== null && next.age < 18) next.under18Mode = true;
      return next;
    });
    setErrors({});
  }, []);

  /**
   * Fills the timezone from the device clock (no GPS involved) and, when the
   * zone maps to a known country, suggests that country too.
   */
  const autoDetectTimezone = useCallback(() => {
    const zone = getDeviceTimezone();
    if (!zone) {
      setLocaleNotice(
        'This device does not report a timezone — please pick one from the list.'
      );
      setTimezonePickerOpen(true);
      return;
    }

    const country = getCountryForTimezone(zone);
    patch({
      timezone: zone,
      ...(country && !draft.countryCode ? { countryCode: country } : {}),
    });
    setLocaleNotice(
      `Timezone set to ${zone.replace(/_/g, ' ')} (${formatUtcOffset(
        getTimezoneOffsetMinutes(zone)
      )}).`
    );
  }, [draft.countryCode, patch]);

  /**
   * Asks for consent, then uses a coarse position to fill in the country.
   * The position itself is never stored — only the resulting ISO country code.
   */
  const requestCountryFromLocation = useCallback(() => {
    Alert.alert(
      'Use approximate location?',
      'This reads your approximate area once and turns it into your country, so you appear on the right national leaderboard. Your coordinates are never stored or sent anywhere else. You can always pick your country by hand instead.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Allow', onPress: () => void detectCountry() },
      ]
    );
  }, []);

  const detectCountry = useCallback(async () => {
    setLocating(true);
    setLocaleNotice(null);
    try {
      const Location = await import('expo-location');

      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocaleNotice(
          'Location permission was not granted — please choose your country from the list.'
        );
        setCountryPickerOpen(true);
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const places = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      const place = places[0];
      const isoCode = place?.isoCountryCode ?? null;
      if (!isoCode) {
        setLocaleNotice(
          'We could not work out your country from that location — please choose it from the list.'
        );
        setCountryPickerOpen(true);
        return;
      }

      const country = getCountry(isoCode);
      patch({ countryCode: isoCode });
      setLocaleNotice(
        `Country set to ${country?.name ?? isoCode} (${isoCode}).`
      );
    } catch {
      setLocaleNotice(
        'Approximate location is not available here — please choose your country from the list.'
      );
      setCountryPickerOpen(true);
    } finally {
      setLocating(false);
    }
  }, [patch]);

  const validateStep = useCallback((): boolean => {
    const next: Record<string, string> = {};

    if (step === 0) {
      if (!draft.displayName.trim()) next.displayName = 'Choose a display handle.';
      if (draft.age === null) next.age = 'Enter your age.';
      else if (draft.age < 12) next.age = 'Athletes must be at least 12 years old.';
      else if (draft.age > 100) next.age = 'Enter a realistic age.';
      if (draft.heightCm !== null && (draft.heightCm < 90 || draft.heightCm > 250)) {
        next.height = 'Enter a height between 90 and 250 cm.';
      }
      if (draft.weightKg !== null && (draft.weightKg < 25 || draft.weightKg > 300)) {
        next.weight = 'Enter a weight between 25 and 300 kg.';
      }
      if (!draft.timezone) next.timezone = 'Timezone is required.';
    }

    if (step === 1) {
      const answered = PAR_Q_QUESTIONS.filter((question) => {
        const value = draft.parQPlusAnswers[question.key];
        return value === true || value === false;
      }).length;
      if (answered < PAR_Q_QUESTIONS.length) {
        next.parq = 'Please answer every PAR-Q+ question before continuing.';
      }
    }

    if (step === 2) {
      if (draft.equipment.length === 0) next.equipment = 'Select at least one option.';
      if (draft.trainingDaysPerWeek < 1 || draft.trainingDaysPerWeek > 7) {
        next.days = 'Choose between 1 and 7 training days per week.';
      }
      if (draft.sessionDurationMinutes < 10 || draft.sessionDurationMinutes > 120) {
        next.duration = 'Choose a session length between 10 and 120 minutes.';
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }, [step, draft]);

  const goNext = useCallback(() => {
    if (!validateStep()) return;
    if (step < 3) {
      setStep((current) => (current + 1) as Step);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [validateStep, step]);

  const goBack = useCallback(() => {
    if (step > 0) {
      setStep((current) => (current - 1) as Step);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [step]);

  const finish = useCallback(() => {
    completeOnboarding({
      ...draft,
      parQPlusCompleted: true,
      parQPlusCompletedAt: new Date().toISOString(),
      parqHasRedFlag: redFlag,
      under18Mode: isUnder18,
      lockedTimezone: true,
    });
  }, [completeOnboarding, draft, redFlag, isUnder18]);

  if (!hydrated) return <LoadingState label="Loading your profile…" />;

  const toggleArray = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <View style={styles.headerTop}>
          {step > 0 ? (
            <Pressable
              onPress={goBack}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Previous step"
            >
              <ChevronLeft color={colors.textMuted} size={22} />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
          <Text style={styles.stepCounter}>
            Step {step + 1} of {STEP_TITLES.length}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.progressTrack}>
          {STEP_TITLES.map((title, index) => (
            <View
              key={title}
              style={[
                styles.progressSegment,
                index <= step && styles.progressSegmentActive,
              ]}
            />
          ))}
        </View>

        <Text style={styles.stepTitle}>{STEP_TITLES[step]}</Text>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 140 }]}
        keyboardShouldPersistTaps="handled"
      >
        {step === 0 ? (
          <>
            <Card>
              <SectionTitle title="Identity" subtitle="How you appear in the app" />
              <Field label="Display handle" error={errors.displayName}>
                <TextInput
                  style={[styles.input, errors.displayName ? styles.inputError : null]}
                  value={draft.displayName}
                  onChangeText={(value) => patch({ displayName: value })}
                  placeholder="athlete_kai"
                  placeholderTextColor={colors.textFaint}
                  autoCapitalize="none"
                  accessibilityLabel="Display handle"
                />
              </Field>

              <Field label="Age" error={errors.age}>
                <TextInput
                  style={[styles.input, errors.age ? styles.inputError : null]}
                  value={draft.age === null ? '' : String(draft.age)}
                  onChangeText={(value) => {
                    const parsed = Number.parseInt(value.replace(/[^0-9]/g, ''), 10);
                    patch({ age: Number.isNaN(parsed) ? null : parsed });
                  }}
                  keyboardType="number-pad"
                  placeholder="18"
                  placeholderTextColor={colors.textFaint}
                  accessibilityLabel="Age"
                />
              </Field>

              {isUnder18 ? (
                <View style={styles.noticeBox}>
                  <ShieldAlert color={colors.warn} size={16} strokeWidth={2.4} />
                  <Text style={styles.noticeText}>
                    Under-18 safety mode will be enabled automatically: age-safe exercises only,
                    conservative targets, and no skipping straight-arm or inverted progressions.
                  </Text>
                </View>
              ) : null}
            </Card>

            <Card>
              <SectionTitle title="Biometrics" subtitle="Used for load and stride defaults" />
              <View style={styles.row}>
                <View style={styles.rowItem}>
                  <Field label="Height" error={errors.height}>
                    <TextInput
                      style={[styles.input, errors.height ? styles.inputError : null]}
                      value={draft.heightCm === null ? '' : String(draft.heightCm)}
                      onChangeText={(value) => {
                        const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ''));
                        patch({ heightCm: Number.isNaN(parsed) ? null : parsed });
                      }}
                      keyboardType="decimal-pad"
                      placeholder={draft.unitPreference === 'imperial' ? 'inches' : 'cm'}
                      placeholderTextColor={colors.textFaint}
                      accessibilityLabel="Height"
                    />
                  </Field>
                </View>
                <View style={styles.rowItem}>
                  <Field label="Weight" error={errors.weight}>
                    <TextInput
                      style={[styles.input, errors.weight ? styles.inputError : null]}
                      value={draft.weightKg === null ? '' : String(draft.weightKg)}
                      onChangeText={(value) => {
                        const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ''));
                        patch({ weightKg: Number.isNaN(parsed) ? null : parsed });
                      }}
                      keyboardType="decimal-pad"
                      placeholder={draft.unitPreference === 'imperial' ? 'lb' : 'kg'}
                      placeholderTextColor={colors.textFaint}
                      accessibilityLabel="Weight"
                    />
                  </Field>
                </View>
              </View>

              <Field label="Sex / gender">
                <View style={styles.chipWrap}>
                  {(
                    [
                      ['male', 'Male'],
                      ['female', 'Female'],
                      ['other', 'Other'],
                      ['prefer_not_to_say', 'Prefer not to say'],
                    ] as [Sex, string][]
                  ).map(([value, label]) => (
                    <Chip
                      key={value}
                      label={label}
                      selected={draft.sex === value}
                      onPress={() => patch({ sex: draft.sex === value ? null : value })}
                    />
                  ))}
                </View>
              </Field>

              <Field label="Units">
                <View style={styles.chipWrap}>
                  {(
                    [
                      ['metric', 'Metric (cm / kg)'],
                      ['imperial', 'Imperial (in / lb)'],
                    ] as [UnitSystem, string][]
                  ).map(([value, label]) => (
                    <Chip
                      key={value}
                      label={label}
                      selected={draft.unitPreference === value}
                      onPress={() => patch({ unitPreference: value })}
                    />
                  ))}
                </View>
              </Field>
            </Card>

            <Card>
              <SectionTitle title="Locale" subtitle="Leaderboards and daily quest timing" />

              <Field label="Country">
                <Pressable
                  style={styles.pickerButton}
                  onPress={() => setCountryPickerOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Choose your country"
                >
                  <Text style={styles.pickerEmoji}>
                    {selectedCountry ? countryFlag(selectedCountry.code) : '🌍'}
                  </Text>
                  <View style={styles.pickerTextWrap}>
                    <Text style={styles.pickerValue}>
                      {selectedCountry ? selectedCountry.name : 'Select a country'}
                    </Text>
                    <Text style={styles.pickerMeta}>
                      {selectedCountry
                        ? selectedCountry.code
                        : 'Used for the national leaderboards'}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </Pressable>
              </Field>

              <Field label="Timezone" error={errors.timezone}>
                <Pressable
                  style={styles.pickerButton}
                  onPress={() => setTimezonePickerOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Choose your timezone"
                >
                  <View style={styles.pickerTextWrap}>
                    <Text style={styles.pickerValue}>
                      {draft.timezone ? draft.timezone.replace(/_/g, ' ') : 'Select a timezone'}
                    </Text>
                    <Text style={styles.pickerMeta}>
                      {timezoneOffsetLabel ?? 'Sets your daily quest and streak timing'}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </Pressable>
              </Field>

              <View style={styles.localeActions}>
                <PrimaryButton
                  label="Use Device Timezone"
                  tone="ghost"
                  onPress={autoDetectTimezone}
                  icon={<LocateFixed size={16} color={colors.text} />}
                />
                <PrimaryButton
                  label={
                    locating
                      ? 'Locating…'
                      : 'Use Approximate Location for Country'
                  }
                  tone="ghost"
                  disabled={locating}
                  onPress={requestCountryFromLocation}
                  icon={<MapPin size={16} color={colors.text} />}
                />
              </View>

              {localeNotice ? (
                <Text style={styles.localeNotice}>{localeNotice}</Text>
              ) : null}

              <Text style={styles.hint}>
                The timezone is locked after onboarding so daily quests and streaks stay
                consistent.
              </Text>
            </Card>
          </>
        ) : null}

        {step === 1 ? (
          <Card>
            <SectionTitle
              title="PAR-Q+ Screening"
              subtitle="Answer honestly — it keeps you safe"
            />
            {errors.parq ? <Text style={styles.errorText}>{errors.parq}</Text> : null}

            {PAR_Q_QUESTIONS.map((question, index) => {
              const answer = draft.parQPlusAnswers[question.key];
              const setAnswer = (value: boolean) => {
                const answers = { ...draft.parQPlusAnswers };
                if (answers[question.key] === value) {
                  delete answers[question.key];
                } else {
                  answers[question.key] = value;
                }
                patch({ parQPlusAnswers: answers });
              };
              return (
                <View key={question.key} style={styles.questionBlock}>
                  <Text style={styles.questionText}>
                    {index + 1}. {question.question}
                  </Text>
                  <View style={styles.chipWrap}>
                    <Chip
                      label="Yes"
                      selected={answer === true}
                      tone="danger"
                      onPress={() => setAnswer(true)}
                    />
                    <Chip
                      label="No"
                      selected={answer === false}
                      onPress={() => setAnswer(false)}
                    />
                  </View>
                </View>
              );
            })}

            {redFlag ? (
              <View style={styles.dangerBox}>
                <AlertTriangle color={colors.danger} size={18} strokeWidth={2.4} />
                <View style={styles.dangerBody}>
                  <Text style={styles.dangerTitle}>Medical clearance recommended</Text>
                  <Text style={styles.dangerText}>
                    One or more answers flagged a health risk. High-intensity and inverted
                    progressions will be restricted until a doctor clears you. Please consult a
                    qualified medical professional before training.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.okBox}>
                <Check color={colors.accent} size={18} strokeWidth={2.6} />
                <Text style={styles.okText}>
                  No red flags detected. You will be prompted to re-screen annually.
                </Text>
              </View>
            )}
          </Card>
        ) : null}

        {step === 2 ? (
          <>
            <Card>
              <SectionTitle title="Equipment" subtitle="What you have available" />
              {errors.equipment ? <Text style={styles.errorText}>{errors.equipment}</Text> : null}
              <View style={styles.chipWrap}>
                {EQUIPMENT_OPTIONS.map((item) => (
                  <Chip
                    key={item}
                    label={EQUIPMENT_LABELS[item]}
                    selected={draft.equipment.includes(item)}
                    onPress={() => patch({ equipment: toggleArray(draft.equipment, item) })}
                  />
                ))}
              </View>
            </Card>

            <Card>
              <SectionTitle
                title="Pain & contraindications"
                subtitle="We will avoid exercises that aggravate these"
              />
              <View style={styles.chipWrap}>
                {(Object.keys(PAIN_LABELS) as ContraindicationTag[]).map((tag) => (
                  <Chip
                    key={tag}
                    label={PAIN_LABELS[tag]}
                    selected={draft.activePainTags.includes(tag)}
                    tone="danger"
                    onPress={() =>
                      patch({ activePainTags: toggleArray(draft.activePainTags, tag) })
                    }
                  />
                ))}
              </View>
            </Card>

            <Card>
              <SectionTitle title="Training context" subtitle="Shapes your daily session" />
              <Field label="Training days per week" error={errors.days}>
                <View style={styles.chipWrap}>
                  {[2, 3, 4, 5, 6].map((days) => (
                    <Chip
                      key={days}
                      label={`${days} days`}
                      selected={draft.trainingDaysPerWeek === days}
                      onPress={() => patch({ trainingDaysPerWeek: days })}
                    />
                  ))}
                </View>
              </Field>

              <Field label="Session length" error={errors.duration}>
                <View style={styles.chipWrap}>
                  {[15, 25, 30, 45, 60].map((minutes) => (
                    <Chip
                      key={minutes}
                      label={`${minutes} min`}
                      selected={draft.sessionDurationMinutes === minutes}
                      onPress={() => patch({ sessionDurationMinutes: minutes })}
                    />
                  ))}
                </View>
              </Field>
            </Card>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Card>
              <SectionTitle
                title="Pick your primary aim"
                subtitle="We assign your sessions automatically from this"
              />
              <View style={styles.goalWrap}>
                {GOALS.map((goal) => {
                  const selected = draft.activeGoal === goal.id;
                  return (
                    <Pressable
                      key={goal.id}
                      style={[styles.goalCard, selected && styles.goalCardActive]}
                      onPress={() => patch({ activeGoal: goal.id })}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <View style={styles.goalHeader}>
                        <Text style={[styles.goalLabel, selected && styles.goalLabelActive]}>
                          {goal.label}
                        </Text>
                        {selected ? (
                          <View style={styles.goalCheck}>
                            <Check color={colors.bg} size={12} strokeWidth={3.4} />
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.goalDescription}>{goal.description}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            <Card>
              <SectionTitle
                title="Secondary aims (optional)"
                subtitle="Adds extra nodes to your path"
              />
              <View style={styles.chipWrap}>
                {GOALS.filter((goal) => goal.id !== draft.activeGoal).map((goal) => (
                  <Chip
                    key={goal.id}
                    label={goal.label}
                    selected={draft.secondaryGoals.includes(goal.id)}
                    onPress={() =>
                      patch({ secondaryGoals: toggleArray(draft.secondaryGoals, goal.id) })
                    }
                  />
                ))}
              </View>
            </Card>

            <Card>
              <SectionTitle title="Ready" subtitle="What happens next" />
              <View style={styles.summaryRow}>
                <Badge label={`Aim: ${GOALS.find((g) => g.id === draft.activeGoal)?.label ?? ''}`} tone="accent" />
                <Badge label={`${draft.trainingDaysPerWeek} days / week`} />
                <Badge label={`${draft.sessionDurationMinutes} min sessions`} />
                {isUnder18 ? <Badge label="Under-18 mode" tone="warn" /> : null}
                {redFlag ? <Badge label="Medical clearance needed" tone="danger" /> : null}
              </View>
            </Card>
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        {step < 3 ? (
          <PrimaryButton label="Continue" onPress={goNext} icon={<ChevronRight size={16} />} />
        ) : (
          <PrimaryButton label="Start Training" onPress={finish} />
        )}
      </View>

      <SearchablePicker
        visible={countryPickerOpen}
        title="Choose your country"
        subtitle="National leaderboards are grouped by country"
        options={countryOptions}
        selectedId={draft.countryCode ?? null}
        searchPlaceholder="Search countries…"
        emptyLabel="No country matches that search"
        onSelect={(option) => {
          patch({ countryCode: option.id });
          setLocaleNotice(
            `Country set to ${option.title} (${option.id}).`
          );
        }}
        onClose={() => setCountryPickerOpen(false)}
      />

      <SearchablePicker
        visible={timezonePickerOpen}
        title="Choose your timezone"
        subtitle="Your daily quest and streak reset at local midnight"
        options={timezoneOptions}
        selectedId={draft.timezone ?? null}
        searchPlaceholder="Search timezones…"
        emptyLabel="No timezone matches that search"
        onSelect={(option) => {
          patch({ timezone: option.id });
          const country = getCountryForTimezone(option.id);
          if (country && !draft.countryCode) {
            patch({ countryCode: country });
          }
          setLocaleNotice(`Timezone set to ${option.id.replace(/_/g, ' ')}.`);
        }}
        onClose={() => setTimezonePickerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSpacer: {
    width: 22,
  },
  stepCounter: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 6,
    marginTop: spacing.md,
  },
  progressSegment: {
    flex: 1,
    height: 3,
    borderRadius: 999,
    backgroundColor: colors.border,
  },
  progressSegmentActive: {
    backgroundColor: colors.accent,
  },
  stepTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    marginTop: spacing.md,
    letterSpacing: -0.4,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  field: {
    marginBottom: spacing.md,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  input: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
  inputError: {
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    marginTop: 5,
    marginBottom: spacing.sm,
  },
  hint: {
    color: colors.textFaint,
    fontSize: 11,
    lineHeight: 16,
  },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  pickerEmoji: {
    fontSize: 22,
  },
  pickerTextWrap: {
    flex: 1,
  },
  pickerValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  pickerMeta: {
    color: colors.textFaint,
    fontSize: 11,
    marginTop: 2,
  },
  localeActions: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  localeNotice: {
    color: colors.info,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rowItem: {
    flex: 1,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  questionBlock: {
    marginBottom: spacing.lg,
  },
  questionText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  noticeBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.warnDim,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  noticeText: {
    color: colors.warn,
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  dangerBox: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.dangerDim,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  dangerBody: {
    flex: 1,
  },
  dangerTitle: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  dangerText: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
  },
  okBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accentDim,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  okText: {
    color: colors.accent,
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },
  goalWrap: {
    gap: spacing.sm,
  },
  goalCard: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  goalCardActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentDim,
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  goalLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  goalLabelActive: {
    color: colors.accent,
  },
  goalCheck: {
    width: 20,
    height: 20,
    borderRadius: 999,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalDescription: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
});
