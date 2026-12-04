import { createAuthClient } from '@neon/auth';
import api from './api';

const ENV_NEON_AUTH_URL = (import.meta.env.VITE_NEON_AUTH_URL || '').trim();
let cachedUrl = ENV_NEON_AUTH_URL || '';
let clientInstance = null;
let clientUrl = '';

export async function resolveNeonAuthUrl() {
  if (cachedUrl) return cachedUrl;
  try {
    const res = await api.get('/auth/config');
    if (res.data?.neonAuthUrl) {
      cachedUrl = String(res.data.neonAuthUrl).trim();
      return cachedUrl;
    }
  } catch (_) {
    // Backend config endpoint unavailable
  }
  return '';
}

export async function getNeonAuthClient() {
  const url = await resolveNeonAuthUrl();
  if (!url) return null;
  if (!clientInstance || clientUrl !== url) {
    clientUrl = url;
    clientInstance = createAuthClient(url);
  }
  return clientInstance;
}

export async function neonSignInWithGoogle({ callbackURL } = {}) {
  const client = await getNeonAuthClient();
  if (!client) {
    throw new Error('Neon Auth is not configured for Google sign-in.');
  }
  const targetCallback = callbackURL || `${window.location.origin}/login?neon_oauth=1`;
  const result = await client.signIn.social({
    provider: 'google',
    callbackURL: targetCallback
  });
  if (result?.error) {
    throw new Error(result.error.message || 'Unable to start Google Sign-In via Neon Auth.');
  }
  if (result?.data?.url && !result?.data?.redirect) {
    window.location.href = result.data.url;
  }
  return result;
}

export async function neonGetSessionAndToken() {
  const client = await getNeonAuthClient();
  if (!client) return null;
  const sessionRes = await client.getSession();
  const sessionUser = sessionRes?.data?.user || null;
  let jwt = sessionRes?.data?.session?.token || null;

  // Neon Auth JWKS verification expects a 3-part signed JWT rather than an opaque session ID
  if (typeof jwt !== 'string' || jwt.split('.').length !== 3) {
    jwt = null;
  }

  if (!sessionUser && !sessionRes?.data?.session) {
    return null;
  }

  if (!jwt && typeof client.token === 'function') {
    const tokenRes = await client.token().catch(() => null);
    const mintedToken = tokenRes?.data?.token || null;
    if (typeof mintedToken === 'string' && mintedToken.split('.').length === 3) {
      jwt = mintedToken;
    }
  }

  return {
    user: sessionUser,
    token: jwt
  };
}

export async function neonSignOut() {
  const client = await getNeonAuthClient();
  if (!client) return;
  try {
    await client.signOut();
  } catch (_) {
    // Ignore signout errors when session already cleared
  }
}
