import Toast from 'react-native-toast-message';

/**
 * One way to tell staff what happened, on both platforms (ToastAndroid shows
 * nothing on iOS). Messages are plain sentences.
 */
export const notify = {
  success: (text1: string, text2?: string) =>
    Toast.show({ type: 'success', text1, text2 }),
  error: (text1: string, text2?: string) =>
    Toast.show({ type: 'error', text1, text2 }),
  info: (text1: string, text2?: string) =>
    Toast.show({ type: 'info', text1, text2 }),
};

// The API client's errors carry a sentence for the user: the server's own message, or one
// about the connection. Anything else (a bug) gets the fallback.
export const errorMessage = (
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string => {
  const known = error as { isApiError?: boolean; message?: string } | null;
  return (known?.isApiError && known.message) || fallback;
};

// Development-only diagnostics. Release builds log nothing, so no personal data
// reaches the device log.
export const logError = (context: string, error: unknown) => {
  if (__DEV__) {
    console.warn(`[${context}]`, (error as Error | null)?.message || error);
  }
};
