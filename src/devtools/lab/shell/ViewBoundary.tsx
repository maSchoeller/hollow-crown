/** Catches render errors of the mounted view, so one bad file or one bug shows an error state instead of a blank shell. */
import { Component, type ComponentChildren } from 'preact';
import { SHELL, WORD } from '../strings/shared';
import { Button } from '../ui/Button';
import { ErrorState } from '../ui/States';

export class ViewBoundary extends Component<{ children: ComponentChildren }, { error?: Error }> {
  override state: { error?: Error } = {};

  override componentDidCatch(error: unknown): void {
    this.setState({ error: error instanceof Error ? error : new Error(String(error)) });
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <ErrorState title={SHELL.viewCrashed} message={error.message} action={<Button onClick={() => this.setState({ error: undefined })}>{WORD.retry}</Button>} />;
  }
}
