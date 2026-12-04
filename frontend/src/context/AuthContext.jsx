import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import {
  resolveNeonAuthUrl,
  neonSignInWithGoogle,
  neonGetSessionAndToken,
  neonSignOut
} from '../services/neonAuth';
import {
  supabase,
  isSupabaseConfigured,
  supabaseSignIn,
  supabaseSignUp,
  supabaseSendMagicLink,
  supabaseSignInWithGoogle,
  supabaseSignOut,
  supabaseGetSession,
  supabaseOnAuthStateChange
} from '../services/supabase';

const AuthContext = createContext();

function readEmailNotice() {
  try {
    const raw = sessionStorage.getItem('mn_last_email_notice');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredUser() {
  try {
    const saved = localStorage.getItem('mn_user');
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    // Never grant cached admin UI access from localStorage before live /auth/me verification
    if (parsed?.role === 'admin') return null;
    return parsed;
  } catch (e) {
    localStorage.removeItem('mn_user');
    return null;
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(true);
  const [oauthSyncing, setOauthSyncing] = useState(false);
  const [oauthError, setOauthError] = useState('');
  const [isNeonAuthActive, setIsNeonAuthActive] = useState(Boolean(import.meta.env.VITE_NEON_AUTH_URL));
  const [lastEmailNotice, setLastEmailNotice] = useState(readEmailNotice);

  const clearOauthError = useCallback(() => setOauthError(''), []);

  const saveEmailNotice = (notice) => {
    if (!notice || !notice.recipient) return;
    setLastEmailNotice(notice);
    try {
      sessionStorage.setItem('mn_last_email_notice', JSON.stringify(notice));
    } catch {}
  };

  const clearLastEmailNotice = () => {
    setLastEmailNotice(null);
    try {
      sessionStorage.removeItem('mn_last_email_notice');
    } catch {}
  };

  const syncSupabaseToBackend = useCallback(async (session) => {
    if (!session?.access_token) return null;
    try {
      const res = await api.post('/auth/supabase-sync', {
        access_token: session.access_token
      });
      if (res.data?.success && res.data.token && res.data.user) {
        localStorage.setItem('mn_token', res.data.token);
        localStorage.setItem('mn_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        if (res.data.email_notification) {
          saveEmailNotice(res.data.email_notification);
        }
        return res.data.user;
      }
    } catch (syncErr) {
      console.warn('Supabase backend sync notice:', syncErr.response?.data?.message || syncErr.message);
    }
    return null;
  }, []);

  const syncNeonToBackend = useCallback(async (jwtToken, intent = {}) => {
    if (!jwtToken) return null;
    try {
      setOauthError('');
      const res = await api.post('/auth/neon-sync', {
        token: jwtToken,
        account_type: intent?.account_type || 'retail',
        shop_name: intent?.shop_name || null,
        gst_number: intent?.gst_number || null
      });
      if (res.data?.success && res.data.token && res.data.user) {
        localStorage.setItem('mn_token', res.data.token);
        localStorage.setItem('mn_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        if (res.data.email_notification) {
          saveEmailNotice(res.data.email_notification);
        }
        return res.data.user;
      }
      setOauthError(res.data?.message || 'Unable to sync Google session.');
    } catch (syncErr) {
      const msg = syncErr.response?.data?.message || syncErr.message || 'Unable to sync Google session.';
      console.warn('Neon Auth sync notice:', msg);
      setOauthError(msg);
    }
    return null;
  }, []);

  useEffect(() => {
    let unsubscribeSupabase = () => {};

    const checkAuth = async () => {
      const params = new URLSearchParams(window.location.search);
      const hasNeonOAuthCallback = params.has('neon_oauth') || params.has('neon_auth_session_verifier');

      // 1. Resolve Neon Auth availability and sync Neon Auth session if present
      try {
        const neonUrl = await resolveNeonAuthUrl();
        setIsNeonAuthActive(Boolean(neonUrl));

        if (neonUrl && (!localStorage.getItem('mn_token') || hasNeonOAuthCallback)) {
          if (hasNeonOAuthCallback) setOauthSyncing(true);
          const neonSession = await neonGetSessionAndToken();
          if (neonSession?.token) {
            let intent = {};
            try {
              const rawIntent = sessionStorage.getItem('mn_oauth_intent');
              if (rawIntent) intent = JSON.parse(rawIntent);
              sessionStorage.removeItem('mn_oauth_intent');
            } catch {}
            await syncNeonToBackend(neonSession.token, intent);
          }
          if (hasNeonOAuthCallback) {
            params.delete('neon_oauth');
            params.delete('neon_auth_session_verifier');
            const remaining = params.toString();
            const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
            window.history.replaceState({}, document.title, cleanUrl);
          }
        }
      } catch (neonErr) {
        const msg = neonErr?.message || 'Google sign-in session check failed.';
        console.warn('Neon Auth session check notice:', msg);
        if (hasNeonOAuthCallback) {
          setOauthError(msg);
        }
      } finally {
        setOauthSyncing(false);
      }

      // 2. Check optional secondary Supabase session if configured
      if (isSupabaseConfigured && supabase) {
        try {
          const session = await supabaseGetSession();
          if (session?.user) {
            const sbUser = session.user;
            const mappedUser = {
              id: sbUser.id,
              email: sbUser.email,
              username: sbUser.user_metadata?.username || sbUser.email.split('@')[0],
              full_name: sbUser.user_metadata?.full_name || sbUser.email.split('@')[0],
              phone: sbUser.user_metadata?.phone || '',
              role: 'customer',
              account_type: sbUser.user_metadata?.account_type || (sbUser.user_metadata?.business_name ? 'wholesale' : 'retail'),
              verification_status: sbUser.user_metadata?.is_verified_wholesale ? 'approved' : 'pending',
              shop_name: sbUser.user_metadata?.business_name || '',
              gst_number: sbUser.user_metadata?.gstin || ''
            };
            setUser(mappedUser);
            localStorage.setItem('mn_user', JSON.stringify(mappedUser));
            if (!localStorage.getItem('mn_token')) {
              await syncSupabaseToBackend(session);
            }
          }

          unsubscribeSupabase = supabaseOnAuthStateChange(async (event, session) => {
            if (session?.user) {
              const sbUser = session.user;
              const mapped = {
                id: sbUser.id,
                email: sbUser.email,
                username: sbUser.user_metadata?.username || sbUser.email.split('@')[0],
                full_name: sbUser.user_metadata?.full_name || sbUser.email.split('@')[0],
                phone: sbUser.user_metadata?.phone || '',
                role: 'customer',
                account_type: sbUser.user_metadata?.account_type || (sbUser.user_metadata?.business_name ? 'wholesale' : 'retail'),
                verification_status: sbUser.user_metadata?.is_verified_wholesale ? 'approved' : 'pending',
                shop_name: sbUser.user_metadata?.business_name || '',
                gst_number: sbUser.user_metadata?.gstin || ''
              };
              setUser(mapped);
              localStorage.setItem('mn_user', JSON.stringify(mapped));
              if (event === 'SIGNED_IN') {
                await syncSupabaseToBackend(session);
              }
            } else if (event === 'SIGNED_OUT') {
              setUser(null);
              localStorage.removeItem('mn_user');
              localStorage.removeItem('mn_token');
            }
          });
        } catch (sbErr) {
          console.warn('Supabase session check notice:', sbErr);
        }
      }

      // 2. Always verify local JWT session against backend so role/approval changes sync live
      const token = localStorage.getItem('mn_token');
      if (token) {
        try {
          const res = await api.get('/auth/me');
          if (res.data.success && res.data.user) {
            setUser(res.data.user);
            localStorage.setItem('mn_user', JSON.stringify(res.data.user));
          }
        } catch (err) {
          if (err.response?.status === 401 || err.response?.status === 403) {
            localStorage.removeItem('mn_token');
            localStorage.removeItem('mn_user');
            setUser(null);
          }
        }
      }

      setLoading(false);
    };

    checkAuth();

    return () => {
      unsubscribeSupabase();
    };
  }, []);

  const login = async (identifier, password) => {
    const cleanIdentifier = String(identifier || '').trim();
    try {
      const res = await api.post('/auth/login', {
        identifier: cleanIdentifier,
        email: cleanIdentifier,
        password
      });
      if (res.data.success) {
        const { token, user: loggedUser, email_notification } = res.data;
        localStorage.setItem('mn_token', token);
        localStorage.setItem('mn_user', JSON.stringify(loggedUser));
        setUser(loggedUser);
        if (email_notification) {
          saveEmailNotice(email_notification);
        }
        // Best-effort secondary Supabase sign-in when configured
        if (isSupabaseConfigured && supabase && cleanIdentifier.includes('@')) {
          supabaseSignIn({ email: cleanIdentifier, password }).catch(() => {});
        }
        return res.data;
      }
      throw new Error(res.data.message || 'Login failed.');
    } catch (apiErr) {
      if (isSupabaseConfigured && supabase && cleanIdentifier.includes('@')) {
        try {
          const data = await supabaseSignIn({ email: cleanIdentifier, password });
          if (data?.session) {
            const synced = await syncSupabaseToBackend(data.session);
            if (synced) return { success: true, user: synced };
          }
          if (data?.user) {
            const mapped = {
              id: data.user.id,
              email: data.user.email,
              username: data.user.user_metadata?.username || cleanIdentifier.split('@')[0],
              full_name: data.user.user_metadata?.full_name || cleanIdentifier.split('@')[0],
              phone: data.user.user_metadata?.phone || '',
              role: 'customer',
              account_type: data.user.user_metadata?.business_name ? 'wholesale' : 'retail',
              verification_status: data.user.user_metadata?.is_verified_wholesale ? 'approved' : 'pending'
            };
            setUser(mapped);
            localStorage.setItem('mn_user', JSON.stringify(mapped));
            return { success: true, user: mapped };
          }
        } catch (sbErr) {
          console.warn('Supabase auth fallback notice:', sbErr.message);
        }
      }
      const errMsg = apiErr.response?.data?.message || apiErr.message || 'Authentication failed. Please check your credentials.';
      throw new Error(errMsg);
    }
  };

  const loginWithMagicLink = async (email) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase email link login requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in environment settings.');
    }
    return supabaseSendMagicLink({ email: String(email || '').trim().toLowerCase() });
  };

  const getOwnerStatus = useCallback(async () => {
    try {
      const res = await api.get('/auth/owner-status');
      return res.data;
    } catch (err) {
      return {
        success: false,
        isRegistered: false,
        registrationClosed: true,
        owner: null,
        message: 'Unable to verify owner configuration.'
      };
    }
  }, []);

  const ownerRegister = async (data) => {
    try {
      const res = await api.post('/auth/owner-register', data);
      if (res.data.success) {
        const { token, user: loggedUser } = res.data;
        localStorage.setItem('mn_token', token);
        localStorage.setItem('mn_user', JSON.stringify(loggedUser));
        setUser(loggedUser);
        return res.data;
      }
      throw new Error(res.data.message || 'Owner registration is disabled.');
    } catch (apiErr) {
      const msg = apiErr.response?.data?.message || apiErr.message || 'Owner registration is disabled.';
      throw new Error(msg);
    }
  };

  const loginWithGoogle = async (intentOptions = null) => {
    if (intentOptions && typeof intentOptions === 'object') {
      try {
        sessionStorage.setItem('mn_oauth_intent', JSON.stringify(intentOptions));
      } catch {}
    }

    const neonUrl = await resolveNeonAuthUrl();
    if (neonUrl) {
      setIsNeonAuthActive(true);
      const callbackPath = intentOptions?.callbackPath && intentOptions.callbackPath.startsWith('/')
        ? intentOptions.callbackPath
        : '/login';
      await neonSignInWithGoogle({
        callbackURL: `${window.location.origin}${callbackPath}?neon_oauth=1`
      });
      return { success: true };
    }

    if (isSupabaseConfigured && supabase) {
      await supabaseSignInWithGoogle();
      return { success: true };
    }

    throw new Error('Google Sign-In requires Neon Auth or Supabase OAuth configuration.');
  };

  const ownerLogin = async (credentials) => {
    const payload = typeof credentials === 'object' && credentials !== null ? credentials : {};
    const cleanEmail = String(payload.email || payload.identifier || '').trim().toLowerCase();
    const cleanPassword = String(payload.password || payload.pin || '').trim();

    if (!cleanEmail || !cleanPassword) {
      throw new Error('Please enter both your authorized Owner Email and Password.');
    }

    try {
      const res = await api.post('/auth/owner-login', {
        email: cleanEmail,
        password: cleanPassword
      });
      if (res.data.success) {
        const { token, user: loggedUser } = res.data;
        localStorage.setItem('mn_token', token);
        localStorage.setItem('mn_user', JSON.stringify(loggedUser));
        setUser(loggedUser);
        return res.data;
      }
      throw new Error(res.data.message || 'Owner authentication failed.');
    } catch (apiErr) {
      const msg = apiErr.response?.data?.message || apiErr.message || 'Owner authentication failed.';
      throw new Error(msg);
    }
  };

  const register = async (userData) => {
    try {
      const res = await api.post('/auth/register', userData);
      if (res.data.success) {
        const { token, user: newUser, email_notification } = res.data;
        localStorage.setItem('mn_token', token);
        localStorage.setItem('mn_user', JSON.stringify(newUser));
        setUser(newUser);
        if (email_notification) {
          saveEmailNotice(email_notification);
        }

        if (isSupabaseConfigured && supabase && userData.email) {
          try {
            await supabaseSignUp({
              email: userData.email,
              password: userData.password,
              full_name: userData.full_name,
              username: userData.username || '',
              phone: userData.phone,
              role: 'customer',
              account_type: userData.account_type || 'retail',
              business_name: userData.shop_name || userData.business_name || '',
              gstin: userData.gst_number || userData.gstin || ''
            });
          } catch (_) {
            // Optional secondary sync
          }
        }
        return res.data;
      }
      throw new Error(res.data.message || 'Registration failed.');
    } catch (apiErr) {
      const errMsg = apiErr.response?.data?.message || apiErr.message || 'Registration failed. Please try again.';
      throw new Error(errMsg);
    }
  };

  const logout = async () => {
    await neonSignOut();
    if (isSupabaseConfigured && supabase) {
      try {
        await supabaseSignOut();
      } catch (e) {}
    }
    try {
      await api.post('/auth/logout');
    } catch (e) {}

    localStorage.removeItem('mn_token');
    localStorage.removeItem('mn_user');
    clearLastEmailNotice();
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data.success && res.data.user) {
        setUser(res.data.user);
        localStorage.setItem('mn_user', JSON.stringify(res.data.user));
      }
    } catch (err) {
      console.warn('Failed to refresh user:', err);
    }
  };

  const isAdmin = Boolean(user && user.role === 'admin');
  const isWholesale = Boolean(user && user.account_type === 'wholesale');
  const isWholesaleApproved = Boolean(isWholesale && user.verification_status === 'approved');
  const isWholesalePending = Boolean(isWholesale && user.verification_status === 'pending');

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      loginWithMagicLink,
      loginWithGoogle,
      oauthSyncing,
      oauthError,
      clearOauthError,
      ownerLogin,
      getOwnerStatus,
      ownerRegister,
      register,
      logout,
      refreshUser,
      lastEmailNotice,
      clearLastEmailNotice,
      isAuthenticated: !!user,
      isAdmin,
      isWholesale,
      isWholesaleApproved,
      isWholesalePending,
      isNeonAuthActive,
      isSupabaseActive: isSupabaseConfigured
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
