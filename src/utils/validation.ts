// Checks the app makes before sending a form, matching the server's own rules.

export const PASSWORD_HINT =
  'At least 8 characters, with at least 2 numbers and no spaces.';

// The server's password policy: 8 to 100 characters, at least 2 digits, no spaces.
export const passwordProblem = (value: string | null | undefined): string => {
  if (!value) {
    return 'Choose a new password.';
  }
  if (/\s/.test(value)) {
    return 'Leave out spaces.';
  }
  if (value.length < 8) {
    return 'Use at least 8 characters.';
  }
  if (value.length > 100) {
    return 'Use at most 100 characters.';
  }
  if ((value.match(/\d/g) || []).length < 2) {
    return 'Include at least 2 numbers.';
  }
  return '';
};

export const isEmail = (value: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
