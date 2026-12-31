import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMsg = error.message || 'An unexpected error occurred.';
    if (displayMsg.startsWith('{')) {
      try {
        const parsed = JSON.parse(displayMsg) as { error?: string; operationType?: string };
        displayMsg = parsed.error
          ? `Database permission error (${parsed.operationType || 'access'}): ${parsed.error}`
          : 'You do not have permission to perform this action.';
      } catch {
        // keep original message
      }
    }
    return { hasError: true, message: displayMsg };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#09090D] text-[#F4F4F6] p-6">
          <div className="max-w-md w-full rounded-2xl border border-red-500/30 bg-[#12121A] p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <h1 className="text-lg font-semibold text-white">Something went wrong</h1>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed mb-5">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload CineCaption AI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
