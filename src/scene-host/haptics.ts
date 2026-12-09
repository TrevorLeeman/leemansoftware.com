// Stands in for 'expo-haptics': a browser has nothing to buzz.
export const ImpactFeedbackStyle = { Light: 'light', Medium: 'medium', Heavy: 'heavy' } as const;
export const NotificationFeedbackType = { Success: 'success', Warning: 'warning', Error: 'error' } as const;
export const impactAsync = (_style?: unknown) => Promise.resolve();
export const notificationAsync = (_type?: unknown) => Promise.resolve();
