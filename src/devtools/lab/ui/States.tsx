import type { ComponentChildren } from 'preact';
import { SHELL, WORD } from '../strings/shared';
import { Button } from './Button';
import './states.css';

/** Nothing to show yet: one sentence of why and, if useful, the action that fixes it. */
export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ComponentChildren }) {
  return (
    <div class="notice">
      <h2 class="t-title">{title}</h2>
      {text && <p class="t-muted">{text}</p>}
      {action && <div class="notice-action">{action}</div>}
    </div>
  );
}

export function LoadingState({ text = WORD.loading }: { text?: string }) {
  return (
    <div class="notice" aria-busy="true" role="status">
      <p class="t-muted">{text}</p>
    </div>
  );
}

export function ErrorState({ title = SHELL.failTitle, message, onRetry, action }: { title?: string; message: string; onRetry?: () => void; action?: ComponentChildren }) {
  return (
    <div class="notice notice-error" role="alert">
      <h2 class="t-title">{title}</h2>
      <p class="t-muted">{message}</p>
      <div class="notice-action">
        {onRetry && <Button onClick={onRetry}>{WORD.retry}</Button>}
        {action}
      </div>
    </div>
  );
}
