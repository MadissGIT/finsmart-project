export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest extends LoginRequest {
  full_name: string;
  welcome?: boolean;
  birth_date?: string;
  goal?: string | null;
  income_range?: string | null;
}

export interface AuthResponse {
  user_id: string;
  email: string;
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
}

export type UserRole = 'user' | 'admin' | 'moderator';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  birth_date?: string | null;
  goal: string | null;
  income_range: string | null;
  preferences_saved: boolean;
  role: UserRole;
  avatar?: Avatar | null;
  notifications_enabled?: boolean;
  display_currency?: DisplayCurrency;
}

export const avatars = {
  fox: { emoji: '🦊', name: 'Лиса' },
  cat: { emoji: '🐱', name: 'Кот' },
  panda: { emoji: '🐼', name: 'Панда' },
  owl: { emoji: '🦉', name: 'Сова' },
  frog: { emoji: '🐸', name: 'Лягушка' },
  bear: { emoji: '🐻', name: 'Медведь' },
} as const;

export type Avatar = keyof typeof avatars;

export function isAvatar(value: unknown): value is Avatar {
  return typeof value === 'string' && Object.hasOwn(avatars, value);
}

export type DisplayCurrency = 'RUB' | 'USD' | 'EUR';

export function isDisplayCurrency(value: unknown): value is DisplayCurrency {
  return value === 'RUB' || value === 'USD' || value === 'EUR';
}
