import React, { useState } from 'react';
import {
  Clapperboard,
  Film,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Subtitles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { signInWithGoogle, isSigningIn, authError, clearAuthError } = useAuth();
  const [showPrivacyDetails, setShowPrivacyDetails] = useState(false);

  return (
    <div className="min-h-screen w-full bg-[#09090D] text-[#F4F4F6] relative overflow-hidden flex flex-col">
      {/* Subtle studio ambience matching CineCaption AI dark theme */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-36 left-1/2 -translate-x-1/2 h-[440px] w-[720px] rounded-full bg-violet-600/15 blur-[130px]" />
        <div className="absolute bottom-[-120px] right-[-100px] h-[360px] w-[360px] rounded-full bg-cyan-600/10 blur-[120px]" />
      </div>

      {/* Minimal Header */}
      <header className="relative z-10 h-16 px-6 md:px-10 border-b border-white/[0.07] bg-[#0B0B10]/70 backdrop-blur-xl flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-950/50">
            <Clapperboard className="w-4 h-4" />
          </span>
          <span>CineCaption AI</span>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
          <Lock className="w-3.5 h-3.5 text-violet-400" />
          <span>Google Sign-In Protected</span>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: Product Positioning */}
          <div className="lg:col-span-7 space-y-6">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-white">
              Turn Every Word
              <br />
              <span className="bg-gradient-to-r from-violet-400 via-fuchsia-300 to-cyan-300 bg-clip-text text-transparent">
                Into Cinema.
              </span>
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 max-w-xl leading-relaxed">
              Sign in with your verified Google account to access your private CineCaption AI
              workspace — AI multilingual captions, Behind Subject depth layering, Premiere-style
              timeline editing, Reel FX, Templates, and AI B-Roll Studio.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <Subtitles className="w-4 h-4 text-violet-400 mb-2" />
                <div className="text-xs font-semibold text-white">Smart Captions</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Hindi, Hinglish, English &amp; Gujarati
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <Film className="w-4 h-4 text-cyan-400 mb-2" />
                <div className="text-xs font-semibold text-white">AI B-Roll Studio</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Story-matched visuals &amp; 1080p/4K export
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <Sparkles className="w-4 h-4 text-amber-400 mb-2" />
                <div className="text-xs font-semibold text-white">Private Workspace</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Files &amp; edits isolated to your account
                </div>
              </div>
            </div>
          </div>

          {/* Right: Login Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/[0.1] bg-[#111118]/90 backdrop-blur-2xl p-6 sm:p-8 shadow-2xl shadow-black/60">
              <div className="flex items-center gap-3 mb-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-cyan-600/20 border border-violet-500/30 text-violet-300">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-white">Sign in to CineCaption AI</h2>
                  <p className="text-xs text-zinc-400">Verified Google account required</p>
                </div>
              </div>

              {authError && (
                <div className="mb-4 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 flex items-start justify-between gap-2">
                  <span className="leading-relaxed">{authError}</span>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="text-red-300 hover:text-white shrink-0 font-semibold cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={isSigningIn}
                className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-white hover:bg-zinc-100 disabled:opacity-65 disabled:cursor-not-allowed px-4 py-3 text-sm font-semibold text-zinc-900 shadow-lg transition-all cursor-pointer"
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-zinc-700" />
                    <span>Signing in with Google…</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              <div className="mt-5 pt-4 border-t border-white/[0.07] space-y-2">
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  No anonymous access or separate passwords. Your account stays isolated so only you
                  can view or edit your uploads and exports.
                </p>
                <button
                  type="button"
                  onClick={() => setShowPrivacyDetails((s) => !s)}
                  className="text-[11px] font-medium text-violet-300 hover:text-violet-200 underline underline-offset-4 cursor-pointer"
                >
                  {showPrivacyDetails ? 'Hide privacy notice' : 'Privacy & data collection notice'}
                </button>
                {showPrivacyDetails && (
                  <div className="mt-2 rounded-xl border border-white/[0.08] bg-black/35 p-3 text-[11px] text-zinc-400 leading-relaxed space-y-1.5">
                    <p>
                      <strong className="text-zinc-200">What we collect:</strong> Your Google
                      display name, verified Gmail address, profile picture URL, account ID, signup
                      date, last login time, session count, and basic feature usage counts.
                    </p>
                    <p>
                      <strong className="text-zinc-200">What we never access:</strong> Your Gmail
                      messages, passwords, Google Drive files, contacts, or calendar data.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
