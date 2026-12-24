import { useEffect, useId, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { duration, ease, useCalmMotion } from '../motion';
import styles from './Screen.module.css';

type Props = {
  title: string;
  /** A form or account screen: one 540px column, centred, on a laptop. */
  narrow?: boolean;
  /** The heading is a name someone typed in (a stall or a dish), shown as entered in every language (FR22). */
  entered?: boolean;
  /** The browser tab's title, when it should differ from the heading. */
  documentTitle?: string;
  /** Requirement ids this screen serves, for traceability. */
  requirements?: string[];
  /**
   * Shows a strip of wall tiles across the top with the heading on the ground
   * under it, the way a kopitiam stall shows its name. `badge` (the plate)
   * sits to the left of the heading and hangs over the strip's trim, `meta`
   * goes under the heading.
   */
  plaque?: { badge?: ReactNode; meta?: ReactNode; size?: 'display' | 'title' };
  /**
   * Set when the page arrived with a shared plate (the badge) and so does not
   * fade in as a whole: everything but the badge fades in here instead, and
   * the badge stays solid while it grows into place.
   */
  fadeAroundBadge?: boolean;
  children?: ReactNode;
};

/** Sets the document title and renders the page heading, which takes focus after a navigation. */
export function Screen({
  title,
  narrow = false,
  entered = false,
  documentTitle,
  requirements = [],
  plaque,
  fadeAroundBadge = false,
  children,
}: Props) {
  const calm = useCalmMotion();
  const fade = fadeAroundBadge && !calm;
  // Two pages can be mounted for a moment during a transition, so ids must be unique.
  const headingId = useId();

  useEffect(() => {
    document.title = `${documentTitle ?? title} | Food Order`;
  }, [title, documentTitle]);

  const heading = (
    <h1
      id={headingId}
      tabIndex={-1}
      translate={entered ? 'no' : undefined}
      className={plaque ? (plaque.size === 'title' ? styles.titleSize : styles.displaySize) : undefined}
    >
      {title}
    </h1>
  );

  return (
    <section
      aria-labelledby={headingId}
      className={narrow ? styles.form : undefined}
      data-requirements={requirements.join(' ') || undefined}
    >
      {plaque ? (
        <header className={styles.signboard}>
          <FadeIn on={fade} className="tile-band" aria-hidden="true" />
          <div className={plaque.badge ? `${styles.plaque} ${styles.withBadge}` : styles.plaque}>
            {plaque.badge}
            <FadeIn on={fade}>
              {heading}
              {plaque.meta && <div className={styles.meta}>{plaque.meta}</div>}
            </FadeIn>
          </div>
        </header>
      ) : (
        heading
      )}
      {fade ? <FadeIn on>{children}</FadeIn> : children}
    </section>
  );
}

/** A div that fades in once when `on`, and is a plain div otherwise. */
function FadeIn({ on, ...props }: { on: boolean; className?: string; 'aria-hidden'?: 'true'; children?: ReactNode }) {
  if (!on) return <div {...props} />;
  return (
    <motion.div
      {...props}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: duration.route, ease: ease.out }}
    />
  );
}
