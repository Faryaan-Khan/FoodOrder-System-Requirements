import { useEffect, type ReactNode } from 'react';

type Props = {
  title: string;
  /** Requirement ids this screen serves, for traceability. */
  requirements?: string[];
  children?: ReactNode;
};

/** Sets the document title and renders the page heading. */
export function Screen({ title, requirements = [], children }: Props) {
  useEffect(() => {
    document.title = `${title} · Food Order`;
  }, [title]);

  return (
    <section aria-labelledby="screen-title" data-requirements={requirements.join(' ') || undefined}>
      <h1 id="screen-title">{title}</h1>
      {children}
    </section>
  );
}
