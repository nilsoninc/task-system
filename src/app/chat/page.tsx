'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MessageSquareOff } from 'lucide-react';
import Link from 'next/link';

export default function ChatDisabledPage() {
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace('/requests');
    }, 1200);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="card-clean max-w-md w-full p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-zinc-100 text-zinc-700 flex items-center justify-center mx-auto">
          <MessageSquareOff className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-black text-zinc-950">Internal Chat Disabled</h1>
        <p className="text-xs text-zinc-500 leading-relaxed">
          Internal Chat has been removed for all roles. Redirecting you to the{' '}
          <strong className="text-zinc-900">Requests &amp; Support</strong> center...
        </p>
        <Link
          href="/requests"
          className="inline-block px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold transition-colors"
        >
          Go to Requests &amp; Support
        </Link>
      </div>
    </div>
  );
}
