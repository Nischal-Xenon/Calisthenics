import React from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';

import { AppStateProvider, useAppState } from '../src/state/AppState';
import { colors } from '../src/theme';

/**
 * Enforces the route gate at the layout level:
 *
 * 1. No session (and not in local preview) → /auth
 * 2. Signed in, onboarding not complete      → /onboarding
 * 3. Signed in and onboarding complete       → /(tabs)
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

export default function RootLayout() {
  useFrameworkReady();

  return (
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
      <StatusBar style="light" />
    </AppStateProvider>
  );
}
