'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useSystem } from '@/context/SystemContext';
import {
  Zap,
  Lock,
  Mail,
  ArrowRight,
  KeyRound,
  X,
  CheckCircle2,
  ShieldCheck,
  UserCheck,
  Sparkles
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { login, systemSettings } = useSystem();
  
  const [email, setEmail] = useState('nileshsoni@gmail.com');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  
  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    startTransition(async () => {
      const success = await login(email, password);
      if (success) {
        router.push('/');
      } else {
        setError('Invalid email or password credentials. Please verify your credentials and try again.');
      }
    });
  };

  const handleDemoFill = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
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
    <div className="min-h-screen bg-white text-zinc-950 flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-brand-500 selection:text-white relative overflow-hidden">
      
      {/* Subtle Background Accents */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-orange-400/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md space-y-6 relative z-10">
        
        {/* Brand Header */}
        <div className="text-center space-y-2">
          {systemSettings.companyInfo.logoUrl ? (
            <img
              src={systemSettings.companyInfo.logoUrl}
              alt="Company Logo"
              className="w-14 h-14 rounded-2xl object-cover ring-2 ring-brand-500/30 mx-auto shadow-glow-orange"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 flex items-center justify-center shadow-glow-orange mx-auto text-white font-bold text-xl">
              <Zap className="w-7 h-7 fill-current" />
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-950 mt-3">
            {systemSettings.companyInfo.name || 'Penguin Peak Technologies Pvt Ltd.'}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 font-medium">
            Enterprise Task, Attendance & HR Management Platform
          </p>
        </div>

        {/* Quick Demo Access Switcher */}
        <div className="bg-zinc-50 border border-zinc-200/80 rounded-2xl p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-brand-500" /> One-Click Demo Accounts
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleDemoFill('nileshsoni@gmail.com', 'admin123')}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-all duration-200 text-center border ${
                email === 'nileshsoni@gmail.com'
                  ? 'bg-zinc-950 text-white border-zinc-950 shadow-xs'
                  : 'bg-white text-zinc-700 hover:border-zinc-300 border-zinc-200/80'
              }`}
            >
              Super Admin
            </button>
            <button
              type="button"
              onClick={() => handleDemoFill('rahul.verma@enterprise.com', 'admin123')}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-all duration-200 text-center border ${
                email === 'rahul.verma@enterprise.com'
                  ? 'bg-zinc-950 text-white border-zinc-950 shadow-xs'
                  : 'bg-white text-zinc-700 hover:border-zinc-300 border-zinc-200/80'
              }`}
            >
              Team Lead
            </button>
            <button
              type="button"
              onClick={() => handleDemoFill('priya.sharma@enterprise.com', 'admin123')}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-all duration-200 text-center border ${
                email === 'priya.sharma@enterprise.com'
                  ? 'bg-zinc-950 text-white border-zinc-950 shadow-xs'
                  : 'bg-white text-zinc-700 hover:border-zinc-300 border-zinc-200/80'
              }`}
            >
              Employee
            </button>
          </div>
        </div>

        {/* Login Form Bento Card */}
        <div className="bg-white border border-zinc-200/90 rounded-3xl p-6 sm:p-8 shadow-bento space-y-5">
          
          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold animate-in fade-in">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="font-bold text-zinc-800 block mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-brand-500" /> Work Email Address
              </label>
              <input
                type="email"
                required
                placeholder="user@enterprise.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 text-xs bg-zinc-50 border border-zinc-200/90 text-zinc-950 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all font-medium placeholder:text-zinc-400"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-zinc-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-brand-500" /> Password
                </label>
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
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 text-xs bg-zinc-50 border border-zinc-200/90 text-zinc-950 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all font-medium placeholder:text-zinc-400"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full py-3 bg-brand-500 hover:bg-brand-600 active:scale-[0.99] disabled:opacity-60 text-white font-extrabold rounded-xl shadow-glow-orange cursor-pointer flex items-center justify-center space-x-2 transition-all duration-200 mt-2 text-xs uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span>{isPending ? 'Authenticating...' : 'Sign In To Platform'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

        </div>

        <p className="text-[11px] text-center text-zinc-400 font-medium">
          Penguin Peak Technologies Pvt Ltd. Platform • Secure Enterprise OS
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
                    className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-extrabold shadow-glow-orange transition-all cursor-pointer"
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
