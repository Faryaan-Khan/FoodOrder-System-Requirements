import type { DietaryTag } from '../engine/contract';
import { tagLabel } from '../lib/labels';
import styles from './DietTags.module.css';

const tone: Record<DietaryTag, string> = {
  halal: styles.leaf!,
  vegetarian: styles.leaf!,
  vegan: styles.leaf!,
  spicy: styles.chilli!,
  contains_nuts: styles.muted!,
  contains_seafood: styles.muted!,
};

/** Diet and allergen tags as plain words, "Halal · Spicy" (FR03, FR07). No pills, no logos. */
export function DietTags({ tags }: { tags: DietaryTag[] }) {
  if (tags.length === 0) return null;
  return (
    <ul className={styles.tags} aria-label="Dietary tags">
      {tags.map((tag) => (
        <li key={tag} className={tone[tag]}>
          {tagLabel[tag]}
        </li>
      ))}
    </ul>
  );
}
