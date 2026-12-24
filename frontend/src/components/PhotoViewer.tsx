import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { animate } from 'motion/react';
import { duration, ease, exitFactor, useCalmMotion } from '../motion';
import { useT } from '../i18n';
import type { ArtCredit } from './dishArt';
import styles from './PhotoViewer.module.css';

type Props = {
  /** The full-size picture. */
  src: string;
  /** What the picture shows, read out by screen readers. */
  alt: string;
  /** Who took a shipped sample photo, shown under it. */
  credit?: ArtCredit | null;
  /** The control that opened the viewer: the photo grows out of it, and focus goes back to it. */
  opener: RefObject<HTMLElement | null>;
  onClose: () => void;
};

/**
 * A stall's photo shown full size over the page, so a customer can see what
 * the dish looks like before ordering. It grows out of the plate that was
 * tapped and closes with the close button, Esc, or a tap outside the photo.
 */
export function PhotoViewer({ src, alt, credit, opener, onClose }: Props) {
  const t = useT();
  const calm = useCalmMotion();
  const backdrop = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);

  // Grow from the plate's box into place before the first paint.
  useLayoutEffect(() => {
    const el = figure.current;
    const shade = backdrop.current;
    if (!el || !shade) return;
    const fade = animate(shade, { opacity: [0, 1] }, { duration: duration.quick, ease: ease.out });
    const from = opener.current?.getBoundingClientRect();
    const to = el.getBoundingClientRect();
    const grow =
      calm || !from || to.width === 0
        ? animate(el, { opacity: [0, 1] }, { duration: duration.quick, ease: ease.out })
        : animate(
            el,
            {
              x: [from.left + from.width / 2 - (to.left + to.width / 2), 0],
              y: [from.top + from.height / 2 - (to.top + to.height / 2), 0],
              scale: [from.width / to.width, 1],
              opacity: [0.6, 1],
            },
            { duration: duration.base, ease: ease.out },
          );
    return () => {
      fade.stop();
      grow.stop();
    };
  }, [calm, opener]);

  // Focus the close button, keep Tab inside the viewer, and close on Esc.
  useEffect(() => {
    const returnTo = opener.current;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void shut();
      } else if (event.key === 'Tab' && backdrop.current) {
        const stops = [...backdrop.current.querySelectorAll<HTMLElement>('button, a[href]')];
        const first = stops[0];
        const last = stops[stops.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = scroll;
      returnTo?.focus();
    };
    // shut only reads refs and props that stay put while the viewer is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function shut() {
    if (closing.current) return;
    closing.current = true;
    const leave = duration.quick * exitFactor;
    await Promise.all([
      backdrop.current && animate(backdrop.current, { opacity: 0 }, { duration: leave, ease: ease.out }),
      figure.current && !calm && animate(figure.current, { scale: 0.96 }, { duration: leave, ease: ease.out }),
    ]);
    onClose();
  }

  return createPortal(
    // Esc closes the viewer from the document's key listener above; a tap on the
    // dimmed page around the photo is a pointer shortcut for the Close button.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={backdrop}
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={(event) => {
        if (event.target === event.currentTarget) void shut();
      }}
    >
      <button ref={close} type="button" className={styles.close} onClick={() => void shut()}>
        {t('photo.close')}
      </button>
      <figure ref={figure} className={styles.figure}>
        <img src={src} alt={alt} className={styles.image} />
        {credit && (
          <figcaption className={styles.credit}>
            {t('photo.creditBy')}{' '}
            <a href={credit.sourceUrl} target="_blank" rel="noreferrer">
              {credit.author}
            </a>
            ,{' '}
            <a href={credit.licenceUrl} target="_blank" rel="noreferrer">
              {credit.licence}
            </a>
          </figcaption>
        )}
      </figure>
    </div>,
    document.body,
  );
}
