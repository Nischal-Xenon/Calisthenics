import React from 'react';
import { Redirect } from 'expo-router';

import { LoadingState } from '../src/components/ui';
import { useAppState } from '../src/state/AppState';

/**
 * Routing gate.
 *
 * 1. No session and not in local preview  → /auth
 * 2. Session but onboarding not completed → /onboarding
 * 3. Session and onboarding complete      → /(tabs)
 *
 * While the auth state is still being resolved (`authMode === 'loading'`) the
 * screen shows a loading state instead of guessing — the app must never
 * bounce the athlete into onboarding or the tabs before it knows who they
 * are. Local Preview is authoritative and needs no server round-trip.
 */
export default function Index() {
  const { hydrated, authMode, localPreview, profile } = useAppState();

  if (!hydrated) return <LoadingState label="Preparing your training…" />;

  if (!localPreview && authMode === 'loading') {
    return <LoadingState label="Preparing your training…" />;
  }

  if (authMode === 'signed-in' && !profile.onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  if (authMode === 'signed-out' && !localPreview) {
    return <Redirect href="/auth" />;
  }

  if (!profile.onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/(tabs)" />;
}
