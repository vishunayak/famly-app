import { Request, Response } from 'express';
import {
  AuthedRequest,
  createServiceApp,
  generateId,
  okResponse,
  requireHouseholdAuth,
  startService,
} from '@famly/service-core';
import { getBrandConfig } from '@famly/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-onboarding-service`;
const PORT = Number(process.env.PORT || 8085);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

interface OnboardingState {
  householdId: string;
  phone?: string;
  verified: boolean;
  enabledModules: string[];
  updatedAt: string;
}

const otpChallenges = new Map<string, string>();
const stateByHousehold = new Map<string, OnboardingState>();

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.post('/v1/onboarding/otp/send', (req: Request, res: Response) => {
  const phone = String(req.body?.phone || '').trim();
  if (!phone) {
    res.status(400).json({ ok: false, service: SERVICE_NAME, error: 'Phone number is required' });
    return;
  }
  const code = process.env.DEV_OTP_CODE || '123456';
  otpChallenges.set(phone, code);
  okResponse(res, SERVICE_NAME, {
    phone,
    sent: true,
    channel: 'sms',
    devHint: process.env.AUTH_MODE === 'dev' ? code : undefined,
  });
});

app.post('/v1/onboarding/otp/verify', (req: Request, res: Response) => {
  const phone = String(req.body?.phone || '').trim();
  const code = String(req.body?.code || '').trim();
  const expected = otpChallenges.get(phone);

  if (!expected || expected !== code) {
    res.status(401).json({ ok: false, service: SERVICE_NAME, error: 'Invalid OTP code' });
    return;
  }

  otpChallenges.delete(phone);
  const householdId = generateId('hh');
  const state: OnboardingState = {
    householdId,
    phone,
    verified: true,
    enabledModules: ['daily_care', 'medical_brain', 'smart_cart'],
    updatedAt: new Date().toISOString(),
  };
  stateByHousehold.set(householdId, state);

  okResponse(res, SERVICE_NAME, {
    householdId,
    verified: true,
    state,
  });
});

app.get('/v1/onboarding/status', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const state = stateByHousehold.get(householdId) || {
    householdId,
    verified: false,
    enabledModules: ['daily_care', 'medical_brain', 'smart_cart'],
    updatedAt: new Date().toISOString(),
  };
  okResponse(res, SERVICE_NAME, state);
});

app.post('/v1/onboarding/modules', requireHouseholdAuth, (req: AuthedRequest, res: Response) => {
  const householdId = req.householdId!;
  const existing = stateByHousehold.get(householdId) || {
    householdId,
    verified: true,
    enabledModules: [],
    updatedAt: new Date().toISOString(),
  };
  const modules = Array.isArray(req.body?.enabledModules)
    ? req.body.enabledModules.map(String)
    : existing.enabledModules;
  const next: OnboardingState = {
    ...existing,
    enabledModules: modules,
    updatedAt: new Date().toISOString(),
  };
  stateByHousehold.set(householdId, next);
  okResponse(res, SERVICE_NAME, next);
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
