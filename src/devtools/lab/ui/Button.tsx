import type { ComponentChildren, JSX } from 'preact';
import './button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'text';

export interface ButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children?: ComponentChildren;
  /** full width (inspector, sheets) */
  block?: boolean;
}

/** Button: primary (one per screen, filled accent), secondary (grey fill), text (accent words). Hit target 44 px. */
export function Button({ variant = 'secondary', block, class: cls, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} class={`button button-${variant}${block ? ' button-block' : ''}${cls ? ` ${String(cls)}` : ''}`} {...rest}>
      {children}
    </button>
  );
}

/** A link that looks like a button (same classes), for navigation. */
export function ButtonLink({ variant = 'secondary', block, href, children }: { variant?: ButtonVariant; block?: boolean; href: string; children: ComponentChildren }) {
  return (
    <a href={href} class={`button button-${variant}${block ? ' button-block' : ''}`}>
      {children}
    </a>
  );
}

/** Square icon button, 44 px, needs an accessible `label`. */
export function IconButton({ label, children, pressed, ...rest }: Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'label'> & { label: string; children: ComponentChildren; pressed?: boolean }) {
  return (
    <button type="button" class="icon-button" aria-label={label} title={label} {...(pressed !== undefined ? { 'aria-pressed': pressed } : {})} {...rest}>
      {children}
    </button>
  );
}
