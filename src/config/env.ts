import Config from 'react-native-config';

/**
 * Values read from .env at build time by react-native-config. After changing .env,
 * rebuild the app; reloading Metro is not enough.
 */
const required = (name: string): string => {
  const value = Config[name];
  if (!value) {
    throw new Error(
      `${name} is missing. Add it to .env (see .env.example) and rebuild the app.`,
    );
  }
  return value;
};

// No trailing slash, e.g. https://api.socialsanitation.com/api/v2
export const API_BASE_URL = required('API_BASE_URL').replace(/\/+$/, '');
