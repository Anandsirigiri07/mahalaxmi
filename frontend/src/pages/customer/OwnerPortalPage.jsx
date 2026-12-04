import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Crown, 
  KeyRound, 
  ArrowRight, 
  Lock,
  AlertTriangle,
  CheckCircle2, 
  TrendingUp, 
  Boxes, 
  Users, 
  Store,
  Sparkles,
  Phone,
  LogOut,
  ShoppingBag
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function OwnerPortalPage() {
  const {
    user,
    isAdmin,
    loading: authLoading,
    ownerLogin,
    loginWithGoogle,
    oauthSyncing,
    oauthError,
    clearOauthError,
    logout,
    getOwnerStatus
  } = useAuth();
  const navigate = useNavigate();

  const [isOwnerRegistered, setIsOwnerRegistered] = useState(null);
  const [hasPasswordAuth, setHasPasswordAuth] = useState(true);
  const [pin, setPin] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && user && isAdmin) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [authLoading, user, isAdmin, navigate]);

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const res = await getOwnerStatus();
        if (res?.success) {
          setIsOwnerRegistered(Boolean(res.isRegistered));
          if (typeof res.hasPasswordAuth === 'boolean') {
            setHasPasswordAuth(res.hasPasswordAuth);
          }
        } else {
          setIsOwnerRegistered(false);
        }
      } catch (err) {
        setIsOwnerRegistered(false);
      }
    };
    checkStatus();
  }, [getOwnerStatus]);

  const handleOwnerGoogleSignIn = async () => {
    setError('');
    clearOauthError();
    setLoading(true);
    try {
      await loginWithGoogle({ callbackPath: '/owner' });
    } catch (err) {
      setError(err.message || 'Owner Google Sign-In failed.');
      setLoading(false);
    }
  };

  const handleAccess = async (e) => {
    e.preventDefault();
    setError('');
    clearOauthError();
    setLoading(true);

    try {
      const res = await ownerLogin({ email: identifier, password: pin });
      if (res?.success) {
        navigate('/admin/dashboard');
      } else {
        setError(res?.message || 'Access denied.');
      }
    } catch (err) {
      setError(err.message || 'Owner authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#1D050D] text-ivory py-12 px-4 sm:px-6 lg:px-8 flex flex-col items-center justify-center relative overflow-hidden">
      {/* Decorative Golden Aura */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-gold/15 rounded-full blur-3xl pointer-events-none"></div>
      
      <div className="max-w-xl w-full relative z-10 space-y-6">
        
        {/* Crown Monogram Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold-light text-xs font-mono tracking-widest uppercase shadow-floating-gold">
            <Crown className="w-3.5 h-3.5 text-gold" />
            <span>Single-Owner Executive Gateway</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-ivory gold-text-glow tracking-wide">
            Mahalaxmi Novelties
          </h1>
          <p className="text-xs sm:text-sm text-ivory/70 max-w-md mx-auto">
            Proprietor Terminal · Sangam Talkies Complex, S.B. Temple Road, Kalaburagi
          </p>
        </div>

        {/* Security & Registration Lock Status Banner */}
        <div className="bg-[#24060f] border border-gold/30 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs shadow-md">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-full bg-gold/20 border border-gold/40 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4 text-gold-light" />
            </div>
            <div>
              <span className="font-semibold text-gold-light block">
                {isOwnerRegistered === false
                  ? 'No Owner Account Configured'
                  : 'Authorized Owner Access Only'}
              </span>
              <span className="text-[11px] text-ivory/60">
                {isOwnerRegistered === false
                  ? 'All previous owners removed. Owner login is locked until credentials are set.'
                  : 'Public registration is disabled. Sign in with authorized owner credentials.'}
              </span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold shrink-0">
            🔒 LOCKED
          </span>
        </div>

        {/* Case 1: If current logged in user is a regular customer (NOT owner) */}
        {user && !isAdmin && (
          <div className="bg-amber-950/40 border border-amber-500/50 rounded-3xl p-6 text-center space-y-4 shadow-lg backdrop-blur-xl">
            <div className="w-12 h-12 rounded-full bg-amber-950 border border-amber-500/60 text-amber-300 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-amber-400" />
            </div>
            <div className="space-y-1">
              <h3 className="font-serif text-lg font-bold text-amber-200">
                Customer Account Detected
              </h3>
              <p className="text-xs text-ivory/70 max-w-md mx-auto leading-relaxed">
                You are currently signed in as <strong className="text-gold-light">{user.full_name || user.email}</strong>. 
                Owner sales analytics, revenue figures, and store administration are strictly confidential and restricted to the Store Proprietor.
              </p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                to="/catalogue"
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold via-gold-light to-gold text-wine-950 font-sans font-bold text-xs uppercase tracking-wider shadow-floating-gold hover:scale-105 transition flex items-center justify-center space-x-1.5"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Browse &amp; Order Store Items</span>
              </Link>
              <button
                onClick={logout}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-black/40 border border-gold/30 text-gold-light font-sans font-semibold text-xs hover:bg-black/60 transition flex items-center justify-center space-x-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out Customer Session</span>
              </button>
            </div>
          </div>
        )}

        {/* Case 2: If current logged in user is already the Owner */}
        {user && isAdmin && (
          <div className="bg-[#280812]/95 border border-gold/50 rounded-3xl p-6 text-center space-y-4 shadow-deep-3d">
            <div className="w-12 h-12 rounded-full bg-wine-950 border border-gold text-gold-light flex items-center justify-center mx-auto shadow-floating-gold">
              <Crown className="w-6 h-6 text-gold" />
            </div>
            <div className="space-y-1">
              <h3 className="font-serif text-lg font-bold text-gold-light">
                Proprietor Session Active
              </h3>
              <p className="text-xs text-ivory/80">
                Logged in as <strong>{user.full_name}</strong>. Your executive analytics and wholesale controls are ready.
              </p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={() => navigate('/admin/dashboard')}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-gold via-gold-light to-gold text-wine-950 font-sans font-bold text-xs uppercase tracking-wider shadow-floating-gold hover:scale-105 transition flex items-center justify-center space-x-2"
              >
                <Crown className="w-4 h-4" />
                <span>Open Owner Executive Dashboard →</span>
              </button>
              <Link
                to="/"
                className="w-full sm:w-auto px-5 py-3 rounded-xl bg-black/40 border border-gold/30 text-gold-light font-sans font-semibold text-xs hover:bg-black/60 transition flex items-center justify-center space-x-1.5"
              >
                <span>Storefront</span>
              </Link>
            </div>
          </div>
        )}

        {/* Case 3: Owner Login Form (When not logged in) */}
        {!user && (
          <div className="bg-[#280812]/95 border border-gold/40 rounded-3xl p-6 sm:p-8 shadow-deep-3d backdrop-blur-xl space-y-6">
            
            {/* Owner Portal Header Card */}
            <div className="p-4 rounded-2xl bg-[#17040a] border border-gold/30 relative">
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-11 h-11 rounded-full bg-wine-950 border border-gold/60 flex items-center justify-center font-serif font-bold text-gold-light text-sm shadow-floating-gold">
                    <Crown className="w-5 h-5 text-gold" />
                  </div>
                  <div>
                    <div className="text-sm font-serif font-bold text-ivory">
                      Store Owner Executive Access
                    </div>
                    <div className="text-[11px] text-gold-light font-medium">
                      {isOwnerRegistered === false
                        ? 'Awaiting Authorized Owner Email & Password'
                        : 'Authorized Email & Password Required'}
                    </div>
                    <div className="flex items-center space-x-1.5 text-[11px] text-ivory/60 mt-0.5">
                      <ShieldCheck className="w-3 h-3 text-gold" />
                      <span>Registration Disabled · Strict Credential Auth</span>
                    </div>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full bg-gold/15 border border-gold/30 text-gold-light text-[10px] font-mono uppercase font-bold">
                  Owner Portal
                </span>
              </div>
            </div>

            {isOwnerRegistered === false && (
              <div className="p-3.5 rounded-xl bg-amber-950/80 border border-amber-500/50 text-amber-200 text-xs leading-relaxed">
                No owner credentials are currently configured. All existing owner accounts have been removed, so owner login is disabled until specific credentials are set.
              </div>
            )}

            {(error || oauthError) && (
              <div className="p-3.5 rounded-xl bg-red-950/80 border border-red-500/50 text-red-200 text-xs">
                {error || oauthError}
              </div>
            )}

            {/* Owner Google Sign-In */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleOwnerGoogleSignIn}
                disabled={loading || oauthSyncing || isOwnerRegistered === false}
                className="w-full py-3.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-900 font-sans font-bold text-xs tracking-wide shadow-md transition flex items-center justify-center space-x-2.5 active:scale-95 border border-stone-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>{oauthSyncing ? 'Verifying Owner Google Account...' : 'Sign In as Owner with Google'}</span>
              </button>

              {hasPasswordAuth && (
                <div className="flex items-center space-x-3">
                  <div className="flex-1 h-px bg-gold/25"></div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-ivory/50">or use owner email &amp; password</span>
                  <div className="flex-1 h-px bg-gold/25"></div>
                </div>
              )}
            </div>

            {/* Owner Login Form */}
            {hasPasswordAuth && (
            <form onSubmit={handleAccess} className="space-y-4">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-gold-light mb-1.5">
                  Owner Email Address:
                </label>
                <input
                  type="email"
                  required
                  disabled={isOwnerRegistered === false}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter authorized Owner Email"
                  className="w-full px-4 py-3 rounded-xl bg-[#140308] border border-gold/40 text-ivory font-mono text-xs focus:border-gold focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  autoComplete="email"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-gold-light mb-1.5">
                  Owner Password:
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    disabled={isOwnerRegistered === false}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Enter Owner Password"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#140308] border border-gold/40 text-ivory font-mono text-sm tracking-widest focus:border-gold focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                    autoComplete="current-password"
                  />
                  <KeyRound className="w-4 h-4 text-gold absolute left-3.5 top-3.5" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || isOwnerRegistered === false}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-gold via-gold-light to-gold text-wine-950 font-sans font-bold text-xs uppercase tracking-wider shadow-floating-gold hover:scale-[1.01] active:scale-95 transition flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span>Verifying Owner Access...</span>
                ) : (
                  <>
                    <Crown className="w-4 h-4" />
                    <span>Unlock Owner Executive Dashboard →</span>
                  </>
                )}
              </button>
            </form>
            )}

            {/* Quick Analytics Summary Box */}
            <div className="pt-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-gold-light mb-2.5">
                Executive Owner Privileges:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-black/30 border border-gold/20">
                  <TrendingUp className="w-3.5 h-3.5 text-gold mx-auto mb-1" />
                  <span className="text-[10px] text-ivory/80 block">Total Sales</span>
                </div>
                <div className="p-2 rounded-xl bg-black/30 border border-gold/20">
                  <Boxes className="w-3.5 h-3.5 text-gold mx-auto mb-1" />
                  <span className="text-[10px] text-ivory/80 block">Stock Health</span>
                </div>
                <div className="p-2 rounded-xl bg-black/30 border border-gold/20">
                  <Users className="w-3.5 h-3.5 text-gold mx-auto mb-1" />
                  <span className="text-[10px] text-ivory/80 block">Wholesale Approvals</span>
                </div>
                <div className="p-2 rounded-xl bg-black/30 border border-gold/20">
                  <Store className="w-3.5 h-3.5 text-gold mx-auto mb-1" />
                  <span className="text-[10px] text-ivory/80 block">Dispatch Control</span>
                </div>
              </div>
            </div>

            <div className="text-center pt-2">
              <Link to="/catalogue" className="text-xs text-gold hover:underline">
                ← Return to Novelty Storefront (Browse Items &amp; Orders)
              </Link>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}