import { handleComponentError } from '@/utils/errorHandler';
import { captureException } from '@/utils/sentry';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Names the section in error reports. Not shown to the borrower. */
  name: string;
  fallback: (retry: () => void) => ReactNode;
}

/**
 * Contains a crash to one section of a page. The app-level `ErrorBoundary` stays the last
 * resort; this one keeps the navigation and the other sections on screen.
 */
export class SectionErrorBoundary extends Component<Props, { failed: boolean }> {
  public state = { failed: false };

  public static getDerivedStateFromError() {
    return { failed: true };
  }

  public componentDidCatch(error: Error, { componentStack }: ErrorInfo) {
    const { name } = this.props;
    captureException(error, { section: name, componentStack });
    handleComponentError(`SectionErrorBoundary(${name})`, error, {
      componentStack: componentStack ?? undefined,
    });
  }

  private readonly retry = () => this.setState({ failed: false });

  public render() {
    return this.state.failed ? this.props.fallback(this.retry) : this.props.children;
  }
}
