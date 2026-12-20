import { Component, type ErrorInfo, type ReactNode } from 'react';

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
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SkillBridge AI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while loading your workspace.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) friendly = String(parsed.error);
      } catch {
        if (this.state.message) friendly = this.state.message;
      }

      return (
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-lg">
          <div className="max-w-md w-full bg-surface-card border border-outline rounded-xl p-2xl shadow-md flex flex-col gap-md text-center">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Unable to Load Workspace
            </h1>
            <p className="text-body-sm text-on-surface-secondary">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-sm px-xl py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
