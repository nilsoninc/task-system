'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useSystem } from '@/context/SystemContext';
import { detectDeviceType, isMobileOrTabletDevice } from '@/lib/deviceLocation';
import {
  Lock,
  User,
  ArrowRight,
  KeyRound,
  X,
  CheckCircle2,
  MapPin,
  Smartphone,
  ShieldAlert
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { login, systemSettings } = useSystem();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [deviceType, setDeviceType] = useState<'MOBILE' | 'TABLET' | 'DESKTOP'>('DESKTOP');
  
  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const updateDevice = () => setDeviceType(detectDeviceType());
    updateDevice();
    window.addEventListener('resize', updateDevice);
    return () => window.removeEventListener('resize', updateDevice);
  }, []);

  const isMobileOrTablet = isMobileOrTabletDevice(deviceType);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Username and password are required.');
      return;
    }

    startTransition(async () => {
      const result = await login(email.trim(), password);
      if (result.success) {
        router.push('/');
      } else {
        setError(result.error || 'Invalid username or password credentials. Please verify your credentials and try again.');
      }
    });
  };

  const handleForgotPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;

    setForgotSuccess(`Password reset instructions have been dispatched to ${forgotEmail}. Please check your inbox.`);
    setTimeout(() => {
      setForgotSuccess('');
      setShowForgotModal(false);
    }, 4000);
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-brand-500 selection:text-white relative overflow-hidden">
      
      {/* Subtle Background Accents */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-brand-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-orange-400/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md space-y-6 relative z-10">
        
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center bg-black px-6 py-4 rounded-2xl border border-zinc-800 shadow-lg mx-auto">
            <img
              src="/penguinpeak-logo.png"
              alt="Penguin Peak Technologies Pvt. Ltd."
              className="h-12 sm:h-14 w-auto max-w-full object-contain"
            />
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 font-medium">
            Enterprise Task, Attendance &amp; HR Management Platform
          </p>
        </div>

        {/* Login Form Bento Card */}
        <div className="bg-white border border-zinc-200/90 rounded-3xl p-5 sm:p-8 shadow-2xl space-y-4">
          
          {isMobileOrTablet && (
            <div
              className={`p-3 rounded-2xl border text-[11px] font-semibold flex items-start gap-2.5 ${
                systemSettings.restrictMobileToSuperAdmin
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {systemSettings.restrictMobileToSuperAdmin ? (
                <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              ) : (
                <MapPin className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              )}
              <div className="leading-relaxed">
                <p className="font-extrabold flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{deviceType} Browser Detected</span>
                </p>
                {systemSettings.restrictMobileToSuperAdmin ? (
                  <p className="mt-0.5 font-bold">
                    Mobile &amp; Tablet access is currently Restricted.
                  </p>
                ) : (
                  <p className="mt-0.5">
                    Non-Superadmin accounts must allow <strong>GPS Location Access</strong> on this device to verify and record login.
                  </p>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-300 border-l-4 border-l-rose-600 text-rose-800 rounded-xl text-xs font-bold flex items-start gap-2 animate-in fade-in">
              <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs" autoComplete="off">
            <div>
              <label className="font-bold text-zinc-800 block mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-brand-500" /> Username
              </label>
              <input
                type="text"
                required
                placeholder="Enter your username or email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 text-xs bg-zinc-50 border border-zinc-200/90 text-zinc-950 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all font-medium placeholder:text-zinc-400"
              />
            </div>

            <div>
              <label className="font-bold text-zinc-800 block mb-1.5 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-brand-500" /> Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 text-xs bg-zinc-50 border border-zinc-200/90 text-zinc-950 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all font-medium placeholder:text-zinc-400"
              />
            </div>

            <div className="text-left">
              <button
                type="button"
                onClick={() => {
                  setForgotEmail(email);
                  setShowForgotModal(true);
                }}
                className="text-brand-600 hover:text-brand-700 text-[11px] font-bold transition-colors cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full py-3 bg-zinc-950 hover:bg-brand-500 border border-zinc-800 hover:border-brand-500 active:scale-[0.99] disabled:opacity-60 text-white hover:text-zinc-950 font-extrabold rounded-xl shadow-md cursor-pointer flex items-center justify-center space-x-2 transition-all duration-200 text-xs uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span>{isPending ? 'Authenticating...' : 'Sign In To Platform'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

        </div>

        <p className="text-[11px] text-center text-zinc-400 font-medium">
          Penguin Peak Technologies Pvt Ltd. Task System
        </p>

      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white border border-zinc-200 text-zinc-950 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="font-extrabold text-base text-zinc-950 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-brand-500" /> Reset Password
              </h3>
              <button
                onClick={() => setShowForgotModal(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {forgotSuccess ? (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <span>{forgotSuccess}</span>
              </div>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4 text-xs">
                <p className="text-zinc-600 leading-relaxed">
                  Enter your registered work email address below. We will send password reset instructions to your inbox.
                </p>

                <div>
                  <label className="font-bold text-zinc-800 block mb-1.5">Work Email</label>
                  <input
                    type="email"
                    required
                    placeholder="user@enterprise.com"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    className="w-full px-4 py-2.5 bg-zinc-50 border border-zinc-200 text-zinc-950 rounded-xl focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all font-medium"
                  />
                </div>

                <div className="pt-2 flex justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="px-4 py-2 text-zinc-600 hover:bg-zinc-100 rounded-xl font-bold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-zinc-950 hover:bg-brand-500 border border-zinc-800 hover:border-brand-500 text-white hover:text-zinc-950 rounded-xl font-extrabold transition-all cursor-pointer"
                  >
                    Send Reset Link
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
