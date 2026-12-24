import { Link, useParams } from 'react-router';
import type { EngineEvent, OptionGroup } from '../engine/contract';
import { useEngineData } from '../hooks/useEngineData';
import { formatSen } from '../lib/money';
import { paths } from '../app/paths';
import { DietTags } from '../components/DietTags';
import { HandTag } from '../components/HandTag';
import { PriceLine } from '../components/PriceLine';
import { Screen } from './Screen';
import styles from './Item.module.css';

/** "Pick 1", "Optional, up to 2", "Pick 1 to 3" for an option group (FR04). */
function groupRule(group: OptionGroup): string {
  if (group.min_select === 0) return group.max_select === 1 ? 'Optional' : `Optional, up to ${group.max_select}`;
  if (group.min_select === group.max_select) return `Pick ${group.min_select}`;
  return `Pick ${group.min_select} to ${group.max_select}`;
}

/** A dish's page: what it is, what it costs and what you can choose with it (FR03, FR04, FR07). */
export default function Item() {
  const { stallId = '', itemId = '' } = useParams();
  const menu = useEngineData(
    `menu:${stallId}`,
    (engine) => engine.getMenu(stallId),
    (e: EngineEvent) => (e.type === 'menu.changed' || e.type === 'stall.changed') && e.stall_id === stallId,
  );
  const item = menu.data?.sections.flatMap((s) => s.items).find((i) => i.id === itemId);

  if (menu.error || (menu.data && !item)) {
    return (
      <Screen title="Dish not found" requirements={['FR03']}>
        <p className={styles.note}>This dish isn't on the menu any more.</p>
        <Link to={stallId ? paths.stall(stallId) : paths.home} className={styles.back}>
          Back to the menu
        </Link>
      </Screen>
    );
  }
  if (!menu.data || !item) {
    return (
      <Screen title="Dish" requirements={['FR03']}>
        <p role="status" className={styles.note}>
          Loading the dish…
        </p>
      </Screen>
    );
  }

  const stall = menu.data.stall;
  return (
    <Screen
      title={item.name}
      requirements={['FR03', 'FR04', 'FR07', 'FR13']}
      plaque={{
        size: 'title',
        meta: (
          <>
            <p>{stall.name}</p>
            {item.available ? (
              <p className={styles.price}>{formatSen(item.price_sen)}</p>
            ) : (
              <p className={styles.soldOut}>
                <HandTag word="Habis" />
                Sold out today
              </p>
            )}
          </>
        ),
      }}
    >
      <Link to={paths.stall(stall.id)} className={styles.back}>
        <span aria-hidden="true">←</span> {stall.name}
      </Link>
      {item.description && <p className={styles.description}>{item.description}</p>}
      <DietTags tags={item.tags} />

      {item.option_groups.map((group) => (
        <section key={group.id} className={styles.group} aria-labelledby={`g-${group.id}`}>
          <h2 id={`g-${group.id}`} className={styles.groupTitle}>
            {group.name} <span className={styles.rule}>{groupRule(group)}</span>
          </h2>
          <ul className={styles.choices}>
            {group.choices.map((choice) => (
              <li key={choice.id}>
                {choice.price_delta_sen > 0 ? (
                  <PriceLine name={choice.name} sen={choice.price_delta_sen} plus />
                ) : (
                  <span className={styles.free}>{choice.name}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className={styles.soon}>Ordering opens soon. For now you can browse every stall's menu.</p>
    </Screen>
  );
}
