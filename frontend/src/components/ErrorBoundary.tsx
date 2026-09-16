import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in application:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-pink-950 p-6 text-center text-white">
          <div className="max-w-md rounded-2xl border border-pink-800 bg-pink-900/60 p-8 shadow-2xl backdrop-blur">
            <h1 className="text-2xl font-bold text-pink-200">Something went wrong</h1>
            <p className="mt-2 text-sm text-pink-300">
              {this.state.error?.message || 'An unexpected error occurred.'}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 rounded-full bg-pink-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-pink-500"
            >
              Refresh Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
