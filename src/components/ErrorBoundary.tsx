import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || 'অপ্রত্যাশিত একটি ত্রুটি ঘটেছে।',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[ErrorBoundary]', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendlyText = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed.error) {
        friendlyText = `ডেটাবেস ত্রুটি (${parsed.operationType ?? 'operation'} ${parsed.path ?? ''}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#18100B] p-6 text-[#FAF0DE]">
        <div className="max-w-md rounded-[8px] border border-[#E5B869]/30 bg-[#23160F] p-6 text-center shadow-2xl">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="font-literary mt-3 text-xl font-bold">
            কিছু একটা সমস্যা হয়েছে
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#D6C2A5] break-words">
            {friendlyText}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-[4px] bg-[#C9963B] px-4 py-2 text-xs font-semibold text-[#1B110A] hover:bg-[#DAA84C] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>পুনরায় লোড করুন</span>
          </button>
        </div>
      </div>
    );
  }
}
