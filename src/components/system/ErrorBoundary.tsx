import { ContactLinks } from '@/components/shared/PolicyContact';
import { DEFAULT_BRANDING } from '@/types/branding';
import { getRecentUserActions, handleComponentError } from '@/utils/errorHandler';
import { captureException } from '@/utils/sentry';
import { AlertTriangle, Copy, Home, RefreshCw } from 'lucide-react';
import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  /** Safe to show and share: random, with no message, stack, URL or account data. */
  reference: string | null;
  copyState: 'idle' | 'copied' | 'failed';
}

/** A short random reference a borrower can quote to support. */
function newReference(): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `ERR-${Date.now().toString(36)}${random}`.toUpperCase();
}

const INITIAL: State = {
  hasError: false,
  error: null,
  errorInfo: null,
  reference: null,
  copyState: 'idle',
};

class ErrorBoundary extends Component<Props, State> {
  public state: State = INITIAL;

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, reference: newReference(), copyState: 'idle' };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });

    // Report to Sentry with the shown reference so support can match it (no-op without a DSN).
    // Delivery is not confirmed here, so the page never says the team was notified.
    captureException(error, {
      componentStack: errorInfo.componentStack,
      reference: this.state.reference,
    });

    handleComponentError('ErrorBoundary', error, {
      componentStack: errorInfo.componentStack ?? undefined,
      recentUserActions: getRecentUserActions(),
    });

    this.props.onError?.(error, errorInfo);
  }

  private handleRetry = () => {
    this.setState(INITIAL);
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  private handleCopyReference = async () => {
    try {
      if (!navigator.clipboard || !this.state.reference) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(this.state.reference);
      this.setState({ copyState: 'copied' });
    } catch {
      this.setState({ copyState: 'failed' });
    }
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Default error UI — plain HTML + Tailwind CSS variables. It renders OUTSIDE all
      // providers, so it MUST NOT call React context hooks (ContactLinks uses none).
      const { reference, copyState } = this.state;
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
          <div className="w-full max-w-md rounded-lg border border-border bg-card p-6">
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[hsl(var(--status-rejected-bg))]">
                <AlertTriangle className="h-6 w-6 text-[hsl(var(--status-rejected))]" aria-hidden />
              </div>
              <h2 className="text-xl font-semibold text-foreground">
                This page could not be shown
              </h2>
            </div>
            <div className="mt-4 space-y-4">
              <p className="text-center text-muted-foreground">
                Try again. If it keeps happening, contact {DEFAULT_BRANDING.general.company_name}{' '}
                and quote this reference.
              </p>

              <div className="rounded-md border border-border bg-muted/50 p-3">
                <p className="text-xs font-medium text-muted-foreground">Reference</p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <span
                    className="min-w-0 select-all break-all font-mono text-sm font-semibold text-foreground"
                    data-testid="error-reference"
                  >
                    {reference}
                  </span>
                  <button
                    type="button"
                    onClick={this.handleCopyReference}
                    aria-label="Copy reference"
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Copy className="h-4 w-4" aria-hidden />
                    <span aria-hidden>{copyState === 'copied' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p role="status" className="mt-1 min-h-4 text-xs text-muted-foreground">
                  {copyState === 'copied'
                    ? 'Reference copied.'
                    : copyState === 'failed'
                      ? 'Could not copy. Select the reference and copy it yourself.'
                      : ''}
                </p>
                <ContactLinks contact={DEFAULT_BRANDING.general} subject={`Error ${reference}`} />
              </div>

              {import.meta.env.DEV && this.state.error && (
                <div className="rounded-md border border-border bg-muted p-3">
                  <h3 className="mb-2 text-sm font-medium text-foreground">
                    Error details (development only)
                  </h3>
                  <pre className="max-h-32 overflow-auto text-xs text-foreground">
                    {this.state.error.message}
                    {'\n\n'}
                    {this.state.error.stack}
                  </pre>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="inline-flex h-10 w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-[hsl(var(--primary-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
                  Try again
                </button>
                <button
                  type="button"
                  onClick={this.handleGoHome}
                  className="inline-flex h-10 w-full items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <Home className="mr-2 h-4 w-4" aria-hidden />
                  Go to home page
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
