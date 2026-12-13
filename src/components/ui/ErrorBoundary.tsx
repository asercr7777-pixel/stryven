import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props { children: ReactNode }
interface State { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State { return { hasError: true }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error('STRYVEN runtime error:', error, info);
  }

  handleReload = () => { window.location.reload(); };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink-950 px-6 text-center text-ink-100">
        <div className="aegis-sheet w-full max-w-md p-8">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-lg border border-white/15 bg-ink-900/75 text-xl font-bold text-accent-400">!</div>
          <p className="mb-2 text-xs font-medium tracking-wide text-accent-400">STRYVEN System</p>
          <h1 className="mb-3 font-display text-2xl font-bold text-ink-100">A temporary system error occurred.</h1>
          <p className="mb-6 text-sm leading-6 text-ink-300">Your progress is safe. Reload STRYVEN and the session will be restored.</p>
          <button type="button" onClick={this.handleReload} className="btn-primary">Reload STRYVEN</button>
        </div>
      </div>
    );
  }
}
