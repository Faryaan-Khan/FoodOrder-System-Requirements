import type { DietaryTag } from '../engine/contract';
import { tagLabel } from '../lib/labels';
import styles from './Tags.module.css';

/** Diet and allergen tags as small painted labels (FR07). */
export function Tags({ tags }: { tags: DietaryTag[] }) {
  if (tags.length === 0) return null;
  return (
    <ul className={styles.tags} aria-label="Dietary tags">
      {tags.map((tag) => (
        <li key={tag} className={tag.startsWith('contains') ? styles.warn : undefined}>
          {tagLabel[tag]}
        </li>
      ))}
    </ul>
  );
}
