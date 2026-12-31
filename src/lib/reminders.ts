import { Platform } from 'react-native';

import { localStore, readJson, writeJson } from './storage';

/**
 * Local-only training reminders.
 *
 * There is no server and no push token: reminders are scheduled by the OS with
 * repeating weekly triggers, so they cost nothing and work offline.
 *
 * `expo-notifications` is loaded lazily and never on web, so importing this
 * module (which the Profile screen does) can never break the web bundle or the
 * Expo Go startup path.
 */

const REMINDERS_KEY = 'calisthenics.reminders.v1';
const CHANNEL_ID = 'training-reminders';
const NOTIFICATION_TYPE = 'training_reminder';

export interface ReminderSettings {
  enabled: boolean;
  /** Local hour (0–23). */
  hour: number;
  /** Local minute (0–59). */
  minute: number;
}

export const defaultReminderSettings: ReminderSettings = {
  enabled: false,
  hour: 18,
  minute: 0,
};

export type ScheduleResult =
  | { ok: true; scheduled: number }
  | { ok: false; reason: 'unsupported' | 'denied' | 'error'; message: string };

export async function readReminderSettings(): Promise<ReminderSettings> {
  const stored = await readJson<ReminderSettings>(
    localStore,
    REMINDERS_KEY,
    defaultReminderSettings
  );
  return { ...defaultReminderSettings, ...stored };
}

export async function writeReminderSettings(settings: ReminderSettings): Promise<void> {
  await writeJson(localStore, REMINDERS_KEY, settings);
}

type NotificationsModule = typeof import('expo-notifications');

let notificationsModule: NotificationsModule | null = null;

/** Loads expo-notifications on native only; returns null on web. */
async function loadNotifications(): Promise<NotificationsModule | null> {
  if (Platform.OS === 'web') return null;
  if (notificationsModule) return notificationsModule;
  try {
    notificationsModule = await import('expo-notifications');
    return notificationsModule;
  } catch {
    return null;
  }
}

/**
 * Maps the athlete's `trainingDaysPerWeek` onto concrete weekdays.
 *
 * Expo uses `1 = Sunday … 7 = Saturday`. The days are spread out from Monday
 * so a 3-day plan becomes Mon/Wed/Fri rather than three back-to-back days.
 */
export function reminderWeekdays(trainingDaysPerWeek: number): number[] {
  const count = Math.max(1, Math.min(7, Math.round(trainingDaysPerWeek)));
  const plans: Record<number, number[]> = {
    1: [2],
    2: [2, 5],
    3: [2, 4, 6],
    4: [2, 3, 5, 6],
    5: [2, 3, 4, 5, 6],
    6: [2, 3, 4, 5, 6, 7],
    7: [1, 2, 3, 4, 5, 6, 7],
  };
  return plans[count] ?? plans[3];
}

/** Installs the foreground handler once, so reminders behave while open. */
let handlerInstalled = false;
function installHandler(Notifications: NotificationsModule): void {
  if (handlerInstalled) return;
  handlerInstalled = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Not fatal — reminders are a nicety.
  }
}

async function ensureChannel(Notifications: NotificationsModule): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Training reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: null,
      vibrationPattern: [0, 200, 100, 200],
    });
  } catch {
    // The default channel is used if a custom one cannot be created.
  }
}

/** Requests notification permission, returning false when denied. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const Notifications = await loadNotifications();
  if (!Notifications) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

/** Cancels only the reminders this app scheduled. */
export async function cancelTrainingReminders(): Promise<void> {
  const Notifications = await loadNotifications();
  if (!Notifications) return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((request) => request.content.data?.type === NOTIFICATION_TYPE)
        .map((request) =>
          Notifications.cancelScheduledNotificationAsync(request.identifier).catch(
            () => undefined
          )
        )
    );
  } catch {
    // Nothing to cancel, or notifications are unavailable.
  }
}

/**
 * Cancels any existing reminders and schedules a weekly notification on each of
 * the athlete's training days at the chosen local time.
 */
export async function scheduleTrainingReminders(
  settings: ReminderSettings,
  trainingDaysPerWeek: number
): Promise<ScheduleResult> {
  const Notifications = await loadNotifications();
  if (!Notifications) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Reminders are available in the Android and iOS app.',
    };
  }

  if (!(await ensureNotificationPermission())) {
    return {
      ok: false,
      reason: 'denied',
      message: 'Notifications are blocked. Enable them in system settings to get reminders.',
    };
  }

  installHandler(Notifications);
  await ensureChannel(Notifications);
  await cancelTrainingReminders();

  const weekdays = reminderWeekdays(trainingDaysPerWeek);
  try {
    for (const weekday of weekdays) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Time to train',
          body: 'Your Calisthenics Path session is ready. Keep the streak alive.',
          data: { type: NOTIFICATION_TYPE },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday,
          hour: settings.hour,
          minute: settings.minute,
          channelId: CHANNEL_ID,
        },
      });
    }
    return { ok: true, scheduled: weekdays.length };
  } catch {
    return {
      ok: false,
      reason: 'error',
      message: 'Could not schedule reminders on this device.',
    };
  }
}
