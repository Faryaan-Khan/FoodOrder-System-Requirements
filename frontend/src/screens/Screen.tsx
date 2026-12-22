import { useEffect, useId, type ReactNode } from 'react';
import styles from './Screen.module.css';

type Props = {
  title: string;
  /** The browser tab's title, when it should differ from the heading. */
  documentTitle?: string;
  /** Requirement ids this screen serves, for traceability. */
  requirements?: string[];
  /**
   * Shows the heading on an enamel plaque hung over a strip of wall tiles, the
   * way a kopitiam stall shows its name. `badge` sits to the left of the
   * heading, `meta` under it.
   */
  plaque?: { badge?: ReactNode; meta?: ReactNode; size?: 'display' | 'title' };
  children?: ReactNode;
};

/** Sets the document title and renders the page heading, which takes focus after a navigation. */
export function Screen({ title, documentTitle, requirements = [], plaque, children }: Props) {
  // Two pages can be mounted for a moment during a transition, so ids must be unique.
  const headingId = useId();

  useEffect(() => {
    document.title = `${documentTitle ?? title} · Food Order`;
  }, [title, documentTitle]);

  const heading = (
    <h1
      id={headingId}
      tabIndex={-1}
      className={plaque ? (plaque.size === 'title' ? styles.titleSize : styles.displaySize) : undefined}
    >
      {title}
    </h1>
  );

  return (
    <section aria-labelledby={headingId} data-requirements={requirements.join(' ') || undefined}>
      {plaque ? (
        <header className={styles.signboard}>
          <div className="tile-band" aria-hidden="true" />
          <div className={plaque.badge ? `${styles.plaque} ${styles.withBadge}` : styles.plaque}>
            {plaque.badge}
            <div>
              {heading}
              {plaque.meta && <div className={styles.meta}>{plaque.meta}</div>}
            </div>
          </div>
        </header>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}
