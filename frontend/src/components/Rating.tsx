import { useT } from '../i18n';
import { ratingText } from '../lib/labels';
import { HandTag } from './HandTag';
import styles from './Rating.module.css';

/**
 * "★ 4.4 (128)", or "No ratings yet" for a stall nobody has rated. A stall
 * that joined the centre recently also carries the hand tag "Baru" (FR02).
 */
export function Rating({ avgX100, count, isNew = false }: { avgX100: number | null; count: number; isNew?: boolean }) {
  const t = useT();
  const rating = ratingText(avgX100);
  if (!rating) {
    return (
      <span>
        {isNew && <HandTag word="Baru" />}
        {t('rating.none')}
      </span>
    );
  }
  return (
    <span>
      {isNew && <HandTag word="Baru" />}
      <span aria-hidden="true">
        <span className={styles.star}>★</span> {rating} ({count})
      </span>
      <span className="visually-hidden">{t('rating.spoken', { rating, count })}</span>
    </span>
  );
}
