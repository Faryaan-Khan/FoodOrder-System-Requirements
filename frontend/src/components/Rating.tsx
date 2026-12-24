import { ratingText } from '../lib/labels';
import { HandTag } from './HandTag';
import styles from './Rating.module.css';

/** "★ 4.4 (128)", or the hand tag "Baru" and "No ratings yet" for a new stall (FR02). */
export function Rating({ avgX100, count }: { avgX100: number | null; count: number }) {
  const rating = ratingText(avgX100);
  if (!rating) {
    return (
      <span>
        <HandTag word="Baru" />
        No ratings yet
      </span>
    );
  }
  return (
    <span>
      <span aria-hidden="true">
        <span className={styles.star}>★</span> {rating} ({count})
      </span>
      <span className="visually-hidden">
        Rated {rating} out of 5 from {count} {count === 1 ? 'rating' : 'ratings'}
      </span>
    </span>
  );
}
