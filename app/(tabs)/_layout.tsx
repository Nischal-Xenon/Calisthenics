import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createMaterialTopTabNavigator,
  type MaterialTopTabBarProps,
} from '@react-navigation/material-top-tabs';
import { withLayoutContext } from 'expo-router';
import { Dumbbell, LayoutGrid, Trophy, User } from 'lucide-react-native';

import { colors, spacing } from '../../src/theme';

/**
 * Swipeable bottom tabs (native only).
 *
 * expo-router's built-in `Tabs` is a `bottom-tabs` navigator, which cannot
 * swipe between screens. Here the same four routes are hosted by a
 * `material-top-tabs` navigator placed at the bottom of the screen, so the
 * pager swipe and the bottom bar share one continuous animated position.
 *
 * Web keeps the non-swipeable `_layout.tsx` because `react-native-pager-view`
 * has no React Native Web implementation.
 */

const { Navigator } = createMaterialTopTabNavigator();

const SwipeableTabs = withLayoutContext(Navigator);

const ICONS = {
  index: Dumbbell,
  tracks: LayoutGrid,
  leaderboard: Trophy,
  profile: User,
} as const;

const LABELS: Record<string, string> = {
  index: 'Today',
  tracks: 'Tracks',
  leaderboard: 'Leaderboard',
  profile: 'Profile',
};

/**
 * The dark bottom bar, driven by the pager's animated `position` so the active
 * pill slides in lock-step with the swipe gesture.
 */
function BottomTabBar({ state, descriptors, navigation, position, layout }: MaterialTopTabBarProps) {
  const insets = useSafeAreaInsets();
  const tabCount = state.routes.length;
  const tabWidth = layout.width > 0 ? layout.width / tabCount : 0;

  const translateX =
    tabCount > 1
      ? position.interpolate({
          inputRange: [0, tabCount - 1],
          outputRange: [0, tabWidth * (tabCount - 1)],
          extrapolate: 'clamp',
        })
      : 0;

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: insets.bottom, height: 58 + insets.bottom },
      ]}
    >
      {tabWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            { width: tabWidth, transform: [{ translateX }] },
          ]}
        />
      ) : null}

      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = LABELS[route.name] ?? options.title ?? route.name;
        const focused = state.index === index;
        const Icon = ICONS[route.name as keyof typeof ICONS] ?? Dumbbell;
        const tint = focused ? colors.accent : colors.textFaint;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={label}
            onPress={onPress}
            style={styles.tab}
          >
            <Icon size={22} color={tint} />
            <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  return (
    <SwipeableTabs
      tabBarPosition="bottom"
      screenOptions={{
        swipeEnabled: true,
        animationEnabled: true,
        // The scene keeps its own background so there is no white flash between
        // pages while swiping.
        sceneStyle: { backgroundColor: colors.bg },
      }}
      tabBar={(props) => <BottomTabBar {...props} />}
    >
      <SwipeableTabs.Screen name="index" options={{ title: 'Today' }} />
      <SwipeableTabs.Screen name="tracks" options={{ title: 'Tracks' }} />
      <SwipeableTabs.Screen name="leaderboard" options={{ title: 'Leaderboard' }} />
      <SwipeableTabs.Screen name="profile" options={{ title: 'Profile' }} />
    </SwipeableTabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 2,
    backgroundColor: colors.accent,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    gap: 3,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
});
