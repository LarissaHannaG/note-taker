import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  label: string;
  title: ReactNode;
  help: ReactNode;
  /** The big panel. */
  children: ReactNode;
  /** Buttons, and a field above them if there is one. */
  actions: ReactNode;
  /** Something small between the words and the panel. */
  extra?: ReactNode;
  /** A short explanation right above the buttons. */
  hint?: ReactNode;
  /** Buttons below each other, for long words. */
  stacked?: boolean;
};

/** Words and buttons on the left, one big panel on the right; stacked on a phone. */
export function Screen({ label, title, help, children, actions, extra, hint, stacked }: Props) {
  return (
    <main className="screen">
      <Words label={label} title={title} help={help} />
      {extra}
      <div className="panel">{children}</div>
      {hint && <p className="hint">{hint}</p>}
      <div className={stacked ? "actions stacked" : "actions"}>{actions}</div>
    </main>
  );
}

export function Words({ label, title, help }: Pick<Props, "label" | "title" | "help">) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Every step is a new page to a screen reader, so start reading at its headline.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <header className="words">
      <span className="label">{label}</span>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <p className="help" aria-live="polite">{help}</p>
    </header>
  );
}
