import { Link, useParams } from 'react-router';
import type { EngineEvent, OptionGroup } from '../engine/contract';
import { useEngineData } from '../hooks/useEngineData';
import { formatSen } from '../lib/money';
import { useT, type Translate } from '../i18n';
import { paths } from '../app/paths';
import { DietTags } from '../components/DietTags';
import { HandTag } from '../components/HandTag';
import { PriceLine } from '../components/PriceLine';
import { Screen } from './Screen';
import styles from './Item.module.css';

/** "Pick 1", "Optional, up to 2", "Pick 1 to 3" for an option group (FR04). */
function groupRule(t: Translate, group: OptionGroup): string {
  if (group.min_select === 0)
    return group.max_select === 1 ? t('item.optional') : t('item.optionalUpTo', { max: group.max_select });
  if (group.min_select === group.max_select) return t('item.pick', { n: group.min_select });
  return t('item.pickRange', { min: group.min_select, max: group.max_select });
}

/** A dish's page: what it is, what it costs and what you can choose with it (FR03, FR04, FR07). */
export default function Item() {
  const { stallId = '', itemId = '' } = useParams();
  const t = useT();
  const menu = useEngineData(
    `menu:${stallId}`,
    (engine) => engine.getMenu(stallId),
    (e: EngineEvent) => (e.type === 'menu.changed' || e.type === 'stall.changed') && e.stall_id === stallId,
  );
  const item = menu.data?.sections.flatMap((s) => s.items).find((i) => i.id === itemId);

  if (menu.error || (menu.data && !item)) {
    return (
      <Screen title={t('item.notFound')} requirements={['FR03']}>
        <p className={styles.note}>{t('item.gone')}</p>
        <Link to={stallId ? paths.stall(stallId) : paths.home} className={styles.back}>
          {t('item.backMenu')}
        </Link>
      </Screen>
    );
  }
  if (!menu.data || !item) {
    return (
      <Screen title={t('item.title')} requirements={['FR03']}>
        <p role="status" className={styles.note}>
          {t('item.loading')}
        </p>
      </Screen>
    );
  }

  const stall = menu.data.stall;
  return (
    <Screen
      title={item.name}
      entered
      requirements={['FR03', 'FR04', 'FR07', 'FR13']}
      plaque={{
        size: 'title',
        meta: (
          <>
            <p translate="no">{stall.name}</p>
            {item.available ? (
              <p className={styles.price}>{formatSen(item.price_sen)}</p>
            ) : (
              <p className={styles.soldOut}>
                <HandTag word="Habis" />
                {t('item.soldOutToday')}
              </p>
            )}
          </>
        ),
      }}
    >
      <Link to={paths.stall(stall.id)} className={styles.back}>
        <span aria-hidden="true">←</span> <span translate="no">{stall.name}</span>
      </Link>
      <div className={styles.layout}>
        <div className={styles.about}>
          {item.description && (
            <p className={styles.description} translate="no">
              {item.description}
            </p>
          )}
          <DietTags tags={item.tags} />
        </div>
        <div className={styles.options}>
          {item.option_groups.map((group) => (
            <section key={group.id} className={styles.group} aria-labelledby={`g-${group.id}`}>
              <h2 id={`g-${group.id}`} className={styles.groupTitle}>
                <span translate="no">{group.name}</span> <span className={styles.rule}>{groupRule(t, group)}</span>
              </h2>
              <ul className={styles.choices}>
                {group.choices.map((choice) => (
                  <li key={choice.id}>
                    {choice.price_delta_sen > 0 ? (
                      <PriceLine name={<span translate="no">{choice.name}</span>} sen={choice.price_delta_sen} plus />
                    ) : (
                      <span className={styles.free} translate="no">
                        {choice.name}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className={styles.soon}>{t('item.soon')}</p>
        </div>
      </div>
    </Screen>
  );
}
