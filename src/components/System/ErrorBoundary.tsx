import { Component, type ReactNode } from 'react';
import { CrashScreen } from './CrashScreen';

interface Props {
  children: ReactNode;
  /** Inside AppShell: the page area fails alone and the menu keeps working. */
  inShell?: boolean;
  /** A change (the route) clears the error, so moving to another page recovers. */
  resetKey?: string;
}

interface State {
  error: unknown;
  key: string | undefined;
}

/**
 * Catches render errors so a bug shows a calm screen with a support code instead of a blank page.
 * React itself still reports the error to the browser console; nothing is sent anywhere (no telemetry).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  render(): ReactNode {
    if (this.state.error === null) return this.props.children;
    const retry = this.props.inShell ? () => this.setState({ error: null }) : undefined;
    return <CrashScreen error={this.state.error} inShell={this.props.inShell} onRetry={retry} />;
  }
}
