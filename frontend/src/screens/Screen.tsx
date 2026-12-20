import { useEffect, useId, type ReactNode } from 'react';

type Props = {
  title: string;
  /** Requirement ids this screen serves, for traceability. */
  requirements?: string[];
  children?: ReactNode;
};

/** Sets the document title and renders the page heading, which takes focus after a navigation. */
export function Screen({ title, requirements = [], children }: Props) {
  // Two pages can be mounted for a moment during a transition, so ids must be unique.
  const headingId = useId();

  useEffect(() => {
    document.title = `${title} · Food Order`;
  }, [title]);

  return (
    <section aria-labelledby={headingId} data-requirements={requirements.join(' ') || undefined}>
      <h1 id={headingId} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </section>
  );
}
