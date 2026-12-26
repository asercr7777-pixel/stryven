export const SIGNUP_PASSWORD_MIN_LENGTH = 12;

export interface SignupPasswordRequirements {
  length: boolean;
  lowercase: boolean;
  uppercase: boolean;
  number: boolean;
  symbol: boolean;
}

export function getSignupPasswordRequirements(password: string): SignupPasswordRequirements {
  return {
    length: password.length >= SIGNUP_PASSWORD_MIN_LENGTH,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: [...password].some((character) => '!@#$%^&*()_+-=[]{};\\:\"|<>?,./`~'.includes(character)),
  };
}

export function isValidSignupPassword(password: string): boolean {
  return Object.values(getSignupPasswordRequirements(password)).every(Boolean);
}

export function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  const requirements = getSignupPasswordRequirements(password);
  const score =
    Number(password.length >= 8) +
    Number(requirements.length) +
    Number(requirements.lowercase) +
    Number(requirements.uppercase) +
    Number(requirements.number) +
    Number(requirements.symbol);
  const labels = ['Too weak', 'Weak', 'Fair', 'Fair', 'Good', 'Strong', 'Very strong'];
  const colors = ['#9f1239', '#e11d48', '#433A9E', '#433A9E', '#2856B8', '#3975E8', '#8C5CFF'];
  return { score, label: labels[score], color: colors[score] };
}
