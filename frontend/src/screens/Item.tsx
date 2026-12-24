import { Link, useParams } from 'react-router';
import type { EngineEvent } from '../engine/contract';
import { useEngineData } from '../hooks/useEngineData';
import { formatSen } from '../lib/money';
import { useT } from '../i18n';
import { paths } from '../app/paths';
import { DietTags } from '../components/DietTags';
import { HandTag } from '../components/HandTag';
import { ItemOrder } from '../features/menu/ItemOrder';
import { Screen } from './Screen';
import styles from './Item.module.css';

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
        {t('item.backTo', { name: stall.name })}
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
          <ItemOrder item={item} menu={menu.data} />
        </div>
      </div>
    </Screen>
  );
}
