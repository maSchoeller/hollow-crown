/** Catches render errors of the routed view, so one bad file or one bug shows an error state instead of a blank shell. */
import { Component, type ComponentChildren } from 'preact';

interface State {
  error?: Error;
}

export class ErrorBoundary extends Component<{ children: ComponentChildren }, State> {
  override state: State = {};

  override componentDidCatch(error: unknown): void {
    this.setState({ error: error instanceof Error ? error : new Error(String(error)) });
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div class="state state-error" role="alert">
        <h2>Diese Ansicht lässt sich nicht darstellen</h2>
        <p>{error.message}</p>
        <p class="muted small">Die anderen Ansichten und der Lauf-Wähler oben funktionieren weiter. Ein Lauf aus einer älteren Version des Labors muss neu gerechnet werden.</p>
        <button type="button" class="btn" onClick={() => this.setState({ error: undefined })}>
          Erneut versuchen
        </button>
      </div>
    );
  }
}
