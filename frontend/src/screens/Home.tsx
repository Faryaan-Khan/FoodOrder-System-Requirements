import { useDeferredValue } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import type { CatalogueQuery, DietaryTag, EngineEvent, Menu, StallSummary } from '../engine/contract';
import { useEngineData } from '../hooks/useEngineData';
import { useSampleCentre } from '../hooks/useSampleCentre';
import { dietFilters, openText, ratingText, tagLabel } from '../lib/labels';
import { formatSen } from '../lib/money';
import { duration, ease, staggerDelay, useCalmMotion } from '../motion';
import { paths } from '../app/paths';
import { PriceLine } from '../components/PriceLine';
import { Screen } from './Screen';
import styles from './Home.module.css';

const catalogueChanged = (e: EngineEvent) =>
  e.type === 'menu.changed' || e.type === 'stall.changed' || e.type === 'settings.changed' || e.type === 'centre.reset';

/** Dishes shown under each stall's name: the first two it can sell now. */
const PREVIEW_DISHES = 2;

/**
 * The stall wall (FR02, FR03, FR07): every stall in the centre as a row on the
 * tiled wall, open ones first, with search across stall, cuisine and dish
 * names, and cuisine and diet filters. The engine decides the order and the
 * matches; this screen only shows them.
 */
export default function Home() {
  const sample = useSampleCentre();
  const [params, setParams] = useSearchParams();
  const text = params.get('q') ?? '';
  const cuisines = params.getAll('cuisine');
  const dietary = params.getAll('diet') as DietaryTag[];
  const deferredText = useDeferredValue(text);

  // The React compiler memoises these; the engine calls are keyed by the query's text form.
  const query: CatalogueQuery = { text: deferredText.trim() || undefined, cuisines, dietary };
  const filtering = Boolean(query.text || query.cuisines?.length || query.dietary?.length);
  const ready = sample === 'ready';

  // All stalls, for the cuisine choices and the dish previews.
  const all = useEngineData(
    ready ? 'catalogue' : null,
    async (engine) => {
      const stalls = await engine.listStalls();
      const menus = await Promise.all(stalls.map((s) => engine.getMenu(s.id)));
      return { stalls, menus: new Map(menus.map((m) => [m.stall.id, m])) };
    },
    catalogueChanged,
  );
  const results = useEngineData(
    ready && filtering ? `search:${JSON.stringify(query)}` : null,
    (engine) => engine.listStalls(query),
    catalogueChanged,
  );

  const shown: StallSummary[] | undefined = filtering ? results.data : all.data?.stalls;
  const cuisineChoices = [...new Set((all.data?.stalls ?? []).map((s) => s.cuisine))].sort((a, b) =>
    a.localeCompare(b),
  );
  const openCount = all.data?.stalls.filter((s) => s.open_state.kind === 'open').length ?? 0;
  const fastest = all.data?.stalls.length ? Math.min(...all.data.stalls.map((s) => s.eta_minutes)) : null;

  const update = (change: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(params);
    change(next);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const toggle = (key: 'cuisine' | 'diet', value: string) =>
    update((next) => {
      const values = next.getAll(key);
      next.delete(key);
      for (const v of values.includes(value) ? values.filter((x) => x !== value) : [...values, value]) {
        next.append(key, v);
      }
    });

  const error = all.error ?? results.error;

  return (
    <Screen
      title="Stalls"
      requirements={['FR02', 'FR03', 'FR07', 'AS-06']}
      plate={{
        eyebrow: 'Hawker centre',
        meta: all.data ? (
          <p>
            {all.data.stalls.length} stalls · {openCount} open now
            {fastest !== null && <> · delivery from {fastest} min</>}
          </p>
        ) : null,
      }}
    >
      <form className={styles.search} role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="stall-search" className={styles.searchLabel}>
          Search stalls and dishes
        </label>
        <input
          id="stall-search"
          type="search"
          value={text}
          placeholder="Nasi lemak, satay, cendol…"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => update((next) => (e.target.value ? next.set('q', e.target.value) : next.delete('q')))}
        />
      </form>

      {cuisineChoices.length > 1 && (
        <fieldset className={styles.filters}>
          <legend>Cuisine</legend>
          {cuisineChoices.map((cuisine) => (
            <Chip key={cuisine} on={cuisines.includes(cuisine)} onToggle={() => toggle('cuisine', cuisine)}>
              {cuisine}
            </Chip>
          ))}
        </fieldset>
      )}
      <fieldset className={styles.filters}>
        <legend>Diet</legend>
        {dietFilters.map((tag) => (
          <Chip key={tag} on={dietary.includes(tag)} onToggle={() => toggle('diet', tag)}>
            {tagLabel[tag]}
          </Chip>
        ))}
      </fieldset>

      {sample === 'loading' && (
        <p role="status" className={styles.note}>
          Setting out the stalls for your first visit…
        </p>
      )}
      {sample === 'failed' && (
        <p role="alert" className={styles.note}>
          The stalls couldn't be set out in this browser. Try reloading the page.
        </p>
      )}
      {error && (
        <p role="alert" className={styles.note}>
          {error.message}
        </p>
      )}

      <div role="status" className="visually-hidden">
        {filtering && shown ? `${shown.length} ${shown.length === 1 ? 'stall matches' : 'stalls match'}` : ''}
      </div>

      {shown && shown.length === 0 && (
        <div className={styles.empty}>
          <p>No stall has that today.</p>
          <button
            type="button"
            className={styles.clear}
            onClick={() => setParams(new URLSearchParams(), { replace: true })}
          >
            Clear search and filters
          </button>
        </div>
      )}

      {shown && shown.length > 0 && <StallWall stalls={shown} menus={all.data?.menus} />}
    </Screen>
  );
}

function Chip({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: string }) {
  return (
    <button type="button" className={styles.chip} aria-pressed={on} onClick={onToggle}>
      {children}
    </button>
  );
}

function StallWall({ stalls, menus }: { stalls: StallSummary[]; menus?: Map<string, Menu> }) {
  const calm = useCalmMotion();
  return (
    <ul className={styles.wall}>
      <AnimatePresence initial={true} mode="popLayout">
        {stalls.map((stall, index) => (
          <motion.li
            key={stall.id}
            layout={calm ? false : 'position'}
            className={stall.open_state.kind === 'open' ? styles.row : `${styles.row} ${styles.closed}`}
            initial={calm ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: duration.quick * 0.7 } }}
            transition={{
              duration: calm ? duration.tap : duration.base,
              ease: ease.out,
              delay: calm ? 0 : staggerDelay(index),
            }}
          >
            <StallRow stall={stall} menu={menus?.get(stall.id)} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

function StallRow({ stall, menu }: { stall: StallSummary; menu?: Menu }) {
  const dishes =
    menu?.sections
      .flatMap((s) => s.items)
      .filter((i) => i.available)
      .slice(0, PREVIEW_DISHES) ?? [];
  const rating = ratingText(stall.rating_avg_x100);
  return (
    <Link to={paths.stall(stall.id)} className={styles.rowLink}>
      <span className={styles.eyebrow}>
        <span>{stall.cuisine}</span>
        <span className={stall.open_state.kind === 'open' ? styles.open : styles.shut}>
          {openText(stall.open_state)}
        </span>
      </span>
      <span className={styles.name}>{stall.name}</span>
      {dishes.length > 0 && (
        <span className={styles.dishes}>
          {dishes.map((d) => (
            <PriceLine key={d.id} name={d.name} sen={d.price_sen} />
          ))}
        </span>
      )}
      <span className={styles.facts}>
        {stall.eta_minutes} min · {formatSen(stall.delivery_fee_sen)} delivery
        {rating ? (
          <>
            {' · '}
            <span aria-label={`Rated ${rating} out of 5 from ${stall.rating_count} ratings`}>
              ★ {rating} ({stall.rating_count})
            </span>
          </>
        ) : (
          ' · No ratings yet'
        )}
      </span>
    </Link>
  );
}
