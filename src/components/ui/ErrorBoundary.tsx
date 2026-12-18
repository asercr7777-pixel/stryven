import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isDynamicImportError } from '../../lib/lazyWithRetry';

interface Props { children: ReactNode }
interface State { hasError: boolean; error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error('STRYVEN runtime error:', error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const isChunkError = isDynamicImportError(this.state.error);
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink-950 px-6 text-center text-ink-100">
        <div className="aegis-sheet w-full max-w-md p-8">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-lg border border-white/15 bg-ink-900/75 text-xl font-bold text-accent-400">!</div>
          <p className="mb-2 text-xs font-medium tracking-wide text-accent-400">STRYVEN System</p>
          <h1 className="mb-3 font-display text-2xl font-bold text-ink-100">
            {isChunkError ? 'Module update required.' : 'A temporary system error occurred.'}
          </h1>
          <p className="mb-6 text-sm leading-6 text-ink-300">
            {isChunkError
              ? 'A workspace module could not load over your current connection. Your progress is safe—retry or reload to fetch the latest version.'
              : 'Your progress is safe. Retry rendering or reload STRYVEN to restore your session.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={this.handleRetry} className="btn-ghost">Try Again</button>
            <button type="button" onClick={this.handleReload} className="btn-primary">Reload STRYVEN</button>
          </div>
        </div>
      </div>
    );
  }
}
