import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  title: string;
  message: string;
}

function formatErrorForUser(error: Error): { title: string; message: string } {
  const raw = error.message || '';
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      const isPermission =
        typeof parsed.error === 'string' &&
        /permission|insufficient|missing/i.test(parsed.error);
      return {
        title: isPermission ? 'Account Permission Required' : 'Cloud Sync Error',
        message: isPermission
          ? 'Your account does not have permission for this cloud action. Please sign in with Google or reload the workspace.'
          : 'Unable to complete a cloud workspace sync operation. Your locally cached stock data remains intact.',
      };
    } catch {
      // Fall through to generic message
    }
  }
  return {
    title: 'Something went wrong',
    message:
      'An unexpected display error occurred. Reloading the workspace will restore your session safely.',
  };
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    title: '',
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const formatted = formatErrorForUser(error);
    return {
      hasError: true,
      title: formatted.title,
      message: formatted.message,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 shadow-lg space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {this.state.title}
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reload Workspace</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
