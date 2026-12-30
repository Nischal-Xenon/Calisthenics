import React from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';

import { AppStateProvider, useAppState } from '../src/state/AppState';
import { colors } from '../src/theme';

/**
 * Enforces the route gate at the layout level:
 *
 * 1. No session (and not in local preview) → /auth
 * 2. Signed in, onboarding not complete      → /onboarding
 * 3. Signed in and onboarding complete       → /(tabs)
 *
 * The gate never blocks rendering: the stack is always mounted, so a slow or
 * failed hydration can never leave the app on the splash screen.
 */
function RouteGate({ children }: { children: React.ReactNode }) {
  const segments = useSegments();
  const router = useRouter();
  const { hydrated, authMode, localPreview, profile } = useAppState();

  const current = segments[0] ?? 'index';
  const onAuth = current === 'auth';
  const onOnboarding = current === 'onboarding';

  React.useEffect(() => {
    if (!hydrated) return;
    // While the auth state is still being resolved the gate must not act —
    // redirecting now would bounce the athlete between screens.
    if (authMode === 'loading') return;

    const needsAuth = authMode === 'signed-out' && !localPreview;
    const needsOnboarding =
      (authMode === 'signed-in' || localPreview) && !profile.onboardingCompleted;

    if (needsAuth && !onAuth) {
      router.replace('/auth');
      return;
    }
    if (needsOnboarding && !onOnboarding) {
      router.replace('/onboarding');
      return;
    }
    if (!needsAuth && !needsOnboarding && onAuth) {
      router.replace('/(tabs)');
    }
  }, [hydrated, authMode, localPreview, profile.onboardingCompleted, onAuth, onOnboarding, router]);

  return <>{children}</>;
}

/**
 * Catches render-time errors so a single broken screen shows a readable
 * message instead of leaving the user on a blank splash screen.
 */
class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    // eslint-disable-next-line no-console
    console.error('App render error:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 8 }}>
          Something went wrong
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
          {this.state.error.message}
        </Text>
      </View>
    );
  }
}

export default function RootLayout() {
  useFrameworkReady();

  return (
    <AppErrorBoundary>
      <AppStateProvider>
        <RouteGate>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="auth" options={{ animation: 'fade' }} />
            <Stack.Screen name="onboarding" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="session" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen
              name="exercise/[id]"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen name="+not-found" />
          </Stack>
        </RouteGate>
      </AppStateProvider>
      <StatusBar style="light" />
    </AppErrorBoundary>
  );
}
