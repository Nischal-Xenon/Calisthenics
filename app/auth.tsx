import React, { useCallback, useState } from 'react';
import {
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
import { Activity, AlertTriangle, Dumbbell, LogIn, ShieldCheck, UserPlus } from 'lucide-react-native';

import { colors, radius, spacing } from '../src/theme';
import { getSupabase } from '../src/lib/supabase';
import { useAppState } from '../src/state/AppState';

type Mode = 'signin' | 'signup';

interface FieldErrors {
  email?: string;
  password?: string;
  form?: string;
}

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { supabaseAvailable, startLocalPreview, updateProfile, refreshSession } = useAppState();

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const validate = useCallback((): boolean => {
    const next: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      next.email = 'Email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = 'Enter a valid email address.';
    }
    if (!password) {
      next.password = 'Password is required.';
    } else if (password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }
    if (mode === 'signup' && !displayName.trim()) {
      next.form = 'Choose a display handle to continue.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [email, password, displayName, mode]);

  const submit = useCallback(async () => {
    setNotice(null);
    if (!validate()) return;

    const supabase = getSupabase();
    if (!supabase) {
      setNotice('Supabase is not configured on this build.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        });
        if (error) throw error;
        updateProfile({ displayName: displayName.trim() });
        setNotice('Account created. Signing you in…');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
      await refreshSession();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong.';
      setErrors({ form: message });
    } finally {
      setLoading(false);
    }
  }, [validate, mode, email, password, displayName, updateProfile, refreshSession]);

  const continueOffline = useCallback(() => {
    startLocalPreview(displayName);
    setNotice('Local preview mode — your progress stays on this device.');
  }, [displayName, startLocalPreview]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <View style={styles.logo}>
            <Dumbbell color={colors.accent} size={26} strokeWidth={2.4} />
          </View>
          <Text style={styles.title}>Calisthenics Coach</Text>
          <Text style={styles.subtitle}>
            Progressive bodyweight strength, planned for you — no guesswork, no gym required.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.tabs}>
            <Pressable
              style={[styles.tab, mode === 'signin' && styles.tabActive]}
              onPress={() => {
                setMode('signin');
                setErrors({});
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === 'signin' }}
            >
              <LogIn
                color={mode === 'signin' ? colors.accent : colors.textFaint}
                size={16}
                strokeWidth={2.4}
              />
              <Text style={[styles.tabText, mode === 'signin' && styles.tabTextActive]}>
                Sign In
              </Text>
            </Pressable>
            <Pressable
              style={[styles.tab, mode === 'signup' && styles.tabActive]}
              onPress={() => {
                setMode('signup');
                setErrors({});
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === 'signup' }}
            >
              <UserPlus
                color={mode === 'signup' ? colors.accent : colors.textFaint}
                size={16}
                strokeWidth={2.4}
              />
              <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
                Create Account
              </Text>
            </Pressable>
          </View>

          {mode === 'signup' ? (
            <View style={styles.field}>
              <Text style={styles.label}>Display handle</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="e.g. athlete_kai"
                placeholderTextColor={colors.textFaint}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Display handle"
              />
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={[styles.input, errors.email ? styles.inputError : null]}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textFaint}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Email"
            />
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={[styles.input, errors.password ? styles.inputError : null]}
              value={password}
              onChangeText={setPassword}
              placeholder="At least 6 characters"
              placeholderTextColor={colors.textFaint}
              secureTextEntry
              autoCapitalize="none"
              accessibilityLabel="Password"
            />
            {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
          </View>

          {errors.form ? (
            <View style={styles.formError}>
              <Text style={styles.formErrorText}>{errors.form}</Text>
            </View>
          ) : null}

          {notice ? (
            <View style={styles.notice}>
              <ShieldCheck color={colors.info} size={14} strokeWidth={2.4} />
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          <Pressable
            style={[styles.primary, loading && styles.primaryDisabled]}
            onPress={submit}
            disabled={loading}
            accessibilityRole="button"
          >
            {loading ? (
              <Activity color={colors.bg} size={18} />
            ) : (
              <Text style={styles.primaryText}>
                {mode === 'signup' ? 'Create Account' : 'Sign In'}
              </Text>
            )}
          </Pressable>

          {!supabaseAvailable ? (
            <>
              <View style={styles.configNotice}>
                <View style={styles.configNoticeRow}>
                  <AlertTriangle color={colors.warn} size={15} strokeWidth={2.4} />
                  <Text style={styles.configNoticeTitle}>
                    Supabase is not configured on this build.
                  </Text>
                </View>
                <Text style={styles.configNoticeHint}>
                  Check your env var names and restart the dev server / preview bundle.
                </Text>
              </View>

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>OR</Text>
                <View style={styles.dividerLine} />
              </View>

              <Pressable
                style={styles.ghost}
                onPress={continueOffline}
                accessibilityRole="button"
              >
                <Text style={styles.ghostText}>Continue Offline (Local Preview)</Text>
              </Pressable>
              <Text style={styles.ghostHint}>
                Supabase credentials are not configured yet, so you can explore the app with
                progress stored on this device only.
              </Text>
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: spacing.lg,
  },
  hero: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logo: {
    width: 58,
    height: 58,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 19,
    maxWidth: 320,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: 4,
    marginBottom: spacing.lg,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  tabActive: {
    backgroundColor: colors.bg,
  },
  tabText: {
    color: colors.textFaint,
    fontSize: 13,
    fontWeight: '700',
  },
  tabTextActive: {
    color: colors.accent,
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
  },
  formError: {
    backgroundColor: colors.dangerDim,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  formErrorText: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.infoDim,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  noticeText: {
    color: colors.info,
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },
  primary: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md + 2,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  primaryDisabled: {
    opacity: 0.6,
  },
  primaryText: {
    color: colors.bg,
    fontSize: 15,
    fontWeight: '800',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginVertical: spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  ghost: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  ghostText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  ghostHint: {
    color: colors.textFaint,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 16,
  },
  configNotice: {
    backgroundColor: colors.warnDim,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.warn,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  configNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  configNoticeTitle: {
    color: colors.warn,
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
  },
  configNoticeHint: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 6,
  },
});
