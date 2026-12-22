import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { motion } from 'motion/react';
import type { EngineEvent, Menu } from '../engine/contract';
import { useEngineData } from '../hooks/useEngineData';
import { openText, ratingText } from '../lib/labels';
import { formatSen } from '../lib/money';
import { duration, ease, useCalmMotion } from '../motion';
import { paths } from '../app/paths';
import { PriceLine } from '../components/PriceLine';
import { Tags } from '../components/Tags';
import { Screen } from './Screen';
import styles from './Stall.module.css';

/**
 * One stall's menu (FR03, FR13): its sections as tabs that stay in reach
 * while you scroll, and every dish as a line on the board with its price.
 * Sold-out dishes stay on the board, struck through, so you know they exist.
 */
export default function Stall() {
  const { stallId = '' } = useParams();
  const menu = useEngineData(
    `menu:${stallId}`,
    (engine) => engine.getMenu(stallId),
    (e: EngineEvent) =>
      (e.type === 'menu.changed' && e.stall_id === stallId) ||
      (e.type === 'stall.changed' && e.stall_id === stallId) ||
      e.type === 'settings.changed',
  );

  if (menu.error) {
    return (
      <Screen title="Stall not found" requirements={['FR03']}>
        <p className={styles.note}>
          {menu.error.code === 'not_found' ? "This stall isn't in the centre any more." : menu.error.message}
        </p>
        <Link to={paths.home} className={styles.back}>
          Back to all stalls
        </Link>
      </Screen>
    );
  }
  if (!menu.data) {
    return (
      <Screen title="Stall menu" requirements={['FR03']}>
        <p role="status" className={styles.note}>
          Loading the menu…
        </p>
      </Screen>
    );
  }
  return <StallMenu menu={menu.data} />;
}

function StallMenu({ menu }: { menu: Menu }) {
  const { stall } = menu;
  const sections = menu.sections.filter((s) => s.items.length > 0);
  const rating = ratingText(stall.rating_avg_x100);
  return (
    <Screen
      title={stall.name}
      requirements={['FR03', 'FR13', 'FR17']}
      plate={{
        eyebrow: stall.cuisine,
        meta: (
          <>
            <p className={stall.open_state.kind === 'open' ? styles.open : undefined}>{openText(stall.open_state)}</p>
            <p>
              {stall.eta_minutes} min · {formatSen(stall.delivery_fee_sen)} delivery
              {rating ? ` · ★ ${rating} from ${stall.rating_count} ratings` : ' · No ratings yet'}
            </p>
          </>
        ),
      }}
    >
      <Link to={paths.home} className={styles.back}>
        <span aria-hidden="true">←</span> All stalls
      </Link>
      {sections.length > 1 && <SectionTabs sections={sections.map((s) => ({ id: s.id, name: s.name }))} />}
      {sections.length === 0 && <p className={styles.note}>This stall hasn't put up its menu yet.</p>}
      {sections.map((section) => (
        <section
          key={section.id}
          id={`section-${section.id}`}
          aria-labelledby={`h-${section.id}`}
          className={styles.section}
        >
          <h2 id={`h-${section.id}`} className={styles.sectionTitle}>
            {section.name}
          </h2>
          <ul className={styles.board}>
            {section.items.map((item) => (
              <li key={item.id}>
                <Link to={paths.item(stall.id, item.id)} className={styles.dish}>
                  <PriceLine
                    name={item.name}
                    sen={item.price_sen}
                    soldOut={!item.available}
                    className={styles.dishLine}
                  />
                  {item.description && <span className={styles.description}>{item.description}</span>}
                  {item.tags.length > 0 && <Tags tags={item.tags} />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Screen>
  );
}

/**
 * Section tabs that stick under the top of the screen. The tile-green bar
 * slides to the section you are reading, so it reports where you are.
 */
function SectionTabs({ sections }: { sections: { id: string; name: string }[] }) {
  const [current, setCurrent] = useState(sections[0]?.id);
  const calm = useCalmMotion();
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id.replace('section-', ''));
      },
      { rootMargin: '-80px 0px -60% 0px' },
    );
    for (const s of sections) {
      const el = document.getElementById(`section-${s.id}`);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav ref={navRef} aria-label="Menu sections" className={styles.tabs}>
      <ul>
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#section-${s.id}`}
              aria-current={current === s.id ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setCurrent(s.id);
                const target = document.getElementById(`section-${s.id}`);
                target?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
                target?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
              }}
            >
              {s.name}
              {current === s.id && (
                <motion.span
                  layoutId="section-tab"
                  className={styles.tabBar}
                  transition={calm ? { duration: 0 } : { duration: duration.quick, ease: ease.out }}
                />
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
