import { useT } from '../i18n';
import { ratingText } from '../lib/labels';
import { HandTag } from './HandTag';
import styles from './Rating.module.css';

/** "★ 4.4 (128)", or the hand tag "Baru" and "No ratings yet" for a new stall (FR02). */
export function Rating({ avgX100, count }: { avgX100: number | null; count: number }) {
  const t = useT();
  const rating = ratingText(avgX100);
  if (!rating) {
    return (
      <span>
        <HandTag word="Baru" />
        {t('rating.none')}
      </span>
    );
  }
  return (
    <span>
      <span aria-hidden="true">
        <span className={styles.star}>★</span> {rating} ({count})
      </span>
      <span className="visually-hidden">{t('rating.spoken', { rating, count })}</span>
    </span>
  );
}
