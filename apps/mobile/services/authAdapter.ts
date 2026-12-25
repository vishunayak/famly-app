import { apiClient } from './apiClient';

export type AuthMode = 'mock' | 'firebase';

export interface AuthSession {
  mode: AuthMode;
  phone: string;
  householdId: string;
  idToken?: string;
}

export interface AuthAdapter {
  readonly mode: AuthMode;
  sendOtp(phone: string): Promise<{ sent: boolean; devHint?: string }>;
  verifyOtp(phone: string, code: string): Promise<AuthSession>;
}

const mockAuthAdapter: AuthAdapter = {
  mode: 'mock',
  async sendOtp(phone: string) {
    // Non-blocking sync with onboarding-service if running locally
    if (phone) {
      apiClient.sendOtp(phone).catch(() => undefined);
    }
    return { sent: true, devHint: '1234' };
  },
  async verifyOtp(phone: string, code: string) {
    if (phone) {
      apiClient.verifyOtp(phone, code).catch(() => undefined);
    }
    return {
      mode: 'mock',
      phone,
      householdId: 'demo-household',
    };
  },
};

const firebaseAuthAdapter: AuthAdapter = {
  mode: 'firebase',
  async sendOtp(_phone: string) {
    // Plug in Firebase Auth signInWithPhoneNumber(auth, phone) when EXPO_PUBLIC_AUTH_MODE=firebase
    throw new Error('Firebase Phone Auth adapter not yet linked. Add firebase config to enable.');
  },
  async verifyOtp(_phone: string, _code: string) {
    // Plug in confirmationResult.confirm(code) and return user.getIdToken()
    throw new Error('Firebase Phone Auth adapter not yet linked. Add firebase config to enable.');
  },
};

export function getAuthAdapter(): AuthAdapter {
  const mode = (process.env.EXPO_PUBLIC_AUTH_MODE || 'mock') as AuthMode;
  return mode === 'firebase' ? firebaseAuthAdapter : mockAuthAdapter;
}

export const authAdapter = getAuthAdapter();
