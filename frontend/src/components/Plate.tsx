import { useLayoutEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';
import { duration, ease, useCalmMotion } from '../motion';
import type { PlateRect } from '../lib/sharedPlate';
import { pictureUrl } from './dishArt';
import styles from './Plate.module.css';

type Props = {
  name: string;
  imageUrl: string | null;
  size: 'row' | 'header';
  /**
   * Where this stall's plate was on screen in the row that was tapped. The
   * header plate then grows from there into place, as one solid plate.
   */
  from?: PlateRect | null;
  /** Kept in place but not drawn, while another plate carries it elsewhere. */
  hidden?: boolean;
};

/** Up to two initials from a stall name: "Kak Nor's Nasi Lemak" -> "KN". */
export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/**
 * The stall's enamel plate with a green rim: its photo, or its initials in
 * kopi brown when it has none or the photo can't load. The sample centre's
 * stalls carry shipped photos of their own dishes (see dishArt.ts).
 */
export function Plate({ name, imageUrl, size, from, hidden = false }: Props) {
  const calm = useCalmMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState(false);
  const src = broken ? null : pictureUrl(imageUrl);

  // Runs before the first paint. The new page starts at the top, so scroll
  // there first, then measure where the plate lands and move it from the box
  // the row's plate had on screen. Both boxes are in viewport terms, so the
  // move starts where the eye was however far the list had been scrolled.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!from || calm || !el) return;
    // The list fading out sits in the same document; hold it where it was on
    // screen, so the rows don't jump to its top while the plate leaves them.
    const lost = window.scrollY;
    if (lost > 0) {
      for (const leaving of document.querySelectorAll<HTMLElement>('[data-route-key][inert]')) {
        leaving.style.translate = `0 ${-lost}px`;
      }
    }
    window.scrollTo(0, 0);
    const to = el.getBoundingClientRect();
    if (to.width === 0) return;
    const controls = animate(
      el,
      {
        x: [from.x + from.width / 2 - (to.left + to.width / 2), 0],
        y: [from.y + from.height / 2 - (to.top + to.height / 2), 0],
        scale: [from.width / to.width, 1],
      },
      { duration: duration.route, ease: ease.inOut },
    );
    // The dish turns a little as the plate is carried, and settles when it lands.
    const turn = picture.current
      ? animate(picture.current, { rotate: [-40, 0] }, { duration: duration.route, ease: ease.out })
      : null;
    return () => {
      controls.stop();
      turn?.stop();
    };
  }, [from, calm]);

  return (
    <span
      ref={ref}
      className={`${styles.plate} ${styles[size]}`}
      style={hidden ? { visibility: 'hidden' } : undefined}
      data-plate=""
      aria-hidden="true"
    >
      {src ? (
        <img
          ref={picture}
          src={src}
          alt=""
          className={calm || from ? styles.photo : `${styles.photo} ${styles.setDown}`}
          onError={() => setBroken(true)}
        />
      ) : (
        <span>{initials(name)}</span>
      )}
    </span>
  );
}
