import { useEffect, useId, type ReactNode } from 'react';
import styles from './Screen.module.css';

type Props = {
  title: string;
  /** Requirement ids this screen serves, for traceability. */
  requirements?: string[];
  /**
   * Shows the heading on an enamel name plate under a strip of wall tiles,
   * the way a kopitiam stall shows its name. `eyebrow` sits above the name,
   * `meta` under it.
   */
  plate?: { eyebrow?: ReactNode; meta?: ReactNode };
  children?: ReactNode;
};

/** Sets the document title and renders the page heading, which takes focus after a navigation. */
export function Screen({ title, requirements = [], plate, children }: Props) {
  // Two pages can be mounted for a moment during a transition, so ids must be unique.
  const headingId = useId();

  useEffect(() => {
    document.title = `${title} · Food Order`;
  }, [title]);

  const heading = (
    <h1 id={headingId} tabIndex={-1} className={plate ? styles.plateTitle : undefined}>
      {title}
    </h1>
  );

  return (
    <section aria-labelledby={headingId} data-requirements={requirements.join(' ') || undefined}>
      {plate ? (
        <header className={styles.signboard}>
          <div className={styles.tiles} aria-hidden="true" />
          <div className={styles.plate}>
            {plate.eyebrow && <p className={styles.eyebrow}>{plate.eyebrow}</p>}
            {heading}
            {plate.meta && <div className={styles.meta}>{plate.meta}</div>}
          </div>
        </header>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}
