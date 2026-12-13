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
    let readable = error.message || 'Une erreur inattendue est survenue.';
    try {
      const parsed = JSON.parse(readable) as { error?: string; operationType?: string; path?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          readable =
            'Quota journalier Firestore atteint. Il sera réinitialisé automatiquement demain (minuit heure du Pacifique).';
        } else {
          readable = `Erreur de synchronisation (${parsed.operationType ?? 'read'}): ${parsed.error}`;
        }
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('PopcornPlay ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full bg-[#0D0E12] text-white flex items-center justify-center p-6">
          <div className="glass rounded-[26px] max-w-md w-full p-7 text-center space-y-5 border border-white/15">
            <div className="w-12 h-12 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-xl font-bold">Connexion interrompue</h1>
              <p className="text-xs text-white/75 leading-relaxed break-words">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-full bg-[#6C151E] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recharger PopcornPlay</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
