import { Component, type ErrorInfo, type ReactNode } from 'react';
import { MessageCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Si è verificato un problema imprevisto. Ricarica la pagina per riprendere.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota')) {
          friendly = 'Limite giornaliero del cloud raggiunto. Riprova domani.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly = 'Permesso negato dal cloud. Verifica di aver effettuato l’accesso correttamente.';
        }
      }
    } catch {
      // keep default friendly message
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UstiChat ErrorBoundary:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh w-full flex-col items-center justify-center bg-[#F2F4F8] p-6 text-center text-slate-900 dark:bg-[#05070B] dark:text-slate-100">
          <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#0066FF] text-white shadow-lg">
            <MessageCircle className="h-8 w-8" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight">
            Qualcosa è andato storto
          </h1>
          <p className="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#0066FF] px-5 text-sm font-semibold text-white hover:bg-[#0052CC]"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Ricarica UstiChat</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
