import {
  useDeferredValue,
  useEffect,
  useId,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Redirect } from '../components/Redirect';
import { AnimatePresence, motion } from 'motion/react';
import type { CatalogueQuery, DietaryTag, EngineEvent, Menu, StallSummary } from '../engine/contract';
import { useEngineData } from '../hooks/useEngineData';
import { useCentreStatus } from '../hooks/useCentreStatus';
import { useSession } from '../app/SessionProvider';
import { CENTRE_NAME } from '../lib/centre';
import { dietFilters, highlightWords, stallStatus, tagLabel, type Highlighted } from '../lib/labels';
import { formatSen } from '../lib/money';
import { useI18n, useT } from '../i18n';
import { duration, ease, exitFactor, staggerDelay, useCalmMotion } from '../motion';
import { paths } from '../app/paths';
import { HandTag } from '../components/HandTag';
import { Plate } from '../components/Plate';
import type { SharedPlateState } from '../lib/sharedPlate';
import { Rating } from '../components/Rating';
import { Screen } from './Screen';
import styles from './Home.module.css';

const catalogueChanged = (e: EngineEvent) =>
  e.type === 'menu.changed' || e.type === 'stall.changed' || e.type === 'settings.changed' || e.type === 'centre.reset';

/** Dishes named under a stall that matched a search, before "+2 more". */
const MATCHES_SHOWN = 3;
/** Skeleton rows wait this long, so a fast load never flashes them. */
const SKELETON_DELAY_MS = 150;

/**
 * The stall list (FR02, FR07): every stall in the centre as a row on the
 * marble, open stalls first and closed ones after, with search across stall,
 * cuisine and dish names and cuisine and diet filters. The engine decides the
 * order and the matches; this screen only shows them.
 */
export default function Home() {
  // FR21: a browser with no centre yet opens on the set-up screen instead.
  const centre = useCentreStatus();
  const { session } = useSession();
  const t = useT();
  const [params, setParams] = useSearchParams();
  const text = params.get('q') ?? '';
  const cuisines = params.getAll('cuisine');
  // Only diet values the engine knows; anything else in the address is ignored.
  const dietary = params.getAll('diet').filter((d): d is DietaryTag => (dietFilters as string[]).includes(d));
  const deferredText = useDeferredValue(text.trim());
  const query: CatalogueQuery = { text: deferredText || undefined, cuisines, dietary };
  const filtering = Boolean(query.text || cuisines.length || dietary.length);
  const ready = centre.data?.has_admin === true;

  const all = useEngineData(ready ? 'stalls' : null, (engine) => engine.listStalls(), catalogueChanged);
  const results = useEngineData(
    ready && filtering ? `search:${JSON.stringify(query)}` : null,
    (engine) => engine.listStalls(query),
    catalogueChanged,
  );
  // Menus are read only while searching by text, to show which dishes matched.
  const shownIds = (results.data ?? []).map((s) => s.id);
  const menus = useEngineData(
    ready && query.text && shownIds.length ? `menus:${shownIds.join(',')}` : null,
    async (engine) =>
      new Map((await Promise.all(shownIds.map((id) => engine.getMenu(id)))).map((m) => [m.stall.id, m])),
    catalogueChanged,
  );

  const shown: StallSummary[] | undefined = filtering ? results.data : all.data;
  const cuisineChoices = [...new Set((all.data ?? []).map((s) => s.cuisine))].sort((a, b) => a.localeCompare(b));
  const open = all.data?.filter((s) => s.open_state.kind === 'open') ?? [];
  const soonest = open.length ? Math.min(...open.map((s) => s.eta_minutes)) : null;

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
  const clearAll = () => setParams(new URLSearchParams(), { replace: true, preventScrollReset: true });

  const error = centre.error ?? all.error ?? results.error;
  const loading = !error && shown === undefined;

  if (centre.data && !centre.data.has_admin) return <Redirect to={paths.setUp} replace />;

  return (
    <Screen
      title={CENTRE_NAME}
      entered
      documentTitle={t('home.documentTitle')}
      requirements={['FR02', 'FR07', 'NFR10', 'FR21']}
      plaque={{
        meta: all.data ? (
          <p>
            {t('home.openCount', { count: open.length })}
            {soonest !== null && t('home.deliveryAbout', { min: soonest })}
          </p>
        ) : null,
      }}
    >
      <SearchField
        value={text}
        onChange={(value) => update((next) => (value ? next.set('q', value) : next.delete('q')))}
      />

      <div className={styles.filters} role="group" aria-label={t('home.filters')}>
        {cuisineChoices.length > 1 &&
          cuisineChoices.map((cuisine) => (
            <Chip key={cuisine} on={cuisines.includes(cuisine)} onToggle={() => toggle('cuisine', cuisine)}>
              <span translate="no">{cuisine}</span>
            </Chip>
          ))}
        {cuisineChoices.length > 1 && <span className={styles.divider} aria-hidden="true" />}
        {dietFilters.map((tag) => (
          <Chip key={tag} on={dietary.includes(tag)} onToggle={() => toggle('diet', tag)}>
            {tagLabel(t, tag)}
          </Chip>
        ))}
      </div>

      {filtering && shown && shown.length > 0 && (
        <div className={styles.resultLine}>
          <p role="status">{t('home.resultCount', { count: shown.length })}</p>
          <button type="button" className={styles.textButton} onClick={clearAll}>
            {t('home.clearAll')}
          </button>
        </div>
      )}

      {centre.data?.sample_loaded && !session && (
        <p className={styles.note}>
          {t('home.sampleNoteBefore')}
          <Link to={paths.signIn}>{t('home.sampleNoteLink')}</Link>
          {t('home.sampleNoteAfter')}
        </p>
      )}
      {error && (
        <div className={styles.problem} role="alert">
          <p>{t('home.loadFailed')}</p>
          <button
            type="button"
            className={styles.textButton}
            onClick={() => (centre.reload(), all.reload(), results.reload())}
          >
            {t('common.tryAgain')}
          </button>
        </div>
      )}
      {loading && <Skeleton />}

      {!filtering && all.data && all.data.length === 0 && (
        <div className={styles.empty}>
          <p role="status" className={styles.emptyTitle}>
            {t('home.noStalls')}
          </p>
          <p>{t('home.noStallsHint')}</p>
        </div>
      )}

      {filtering && shown && shown.length === 0 && (
        <div className={styles.empty}>
          <p role="status" className={styles.emptyTitle}>
            {query.text ? t('home.nothingFor', { text: query.text }) : t('home.nothingMatches')}
          </p>
          <p>{t('home.tryAnother')}</p>
          <button type="button" className={styles.primary} onClick={clearAll}>
            {t('home.clearSearch')}
          </button>
        </div>
      )}

      {shown && shown.length > 0 && <StallGroups stalls={shown} menus={menus.data} text={query.text ?? ''} />}
    </Screen>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const t = useT();
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && value) {
      e.preventDefault();
      onChange('');
    }
  };
  return (
    <form className={styles.search} role="search" onSubmit={(e) => e.preventDefault()}>
      <label htmlFor={id} className={styles.searchLabel}>
        {t('home.searchLabel')}
      </label>
      <div className={styles.field}>
        <svg className={styles.magnifier} viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="M12.6 12.6 17 17" />
        </svg>
        <input
          id={id}
          type="search"
          value={value}
          placeholder={t('home.searchPlaceholder')}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {value && (
          <button
            type="button"
            className={styles.clearText}
            onClick={() => onChange('')}
            aria-label={t('home.clearSearchText')}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 5l10 10M15 5 5 15" />
            </svg>
          </button>
        )}
      </div>
    </form>
  );
}

function Chip({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: ReactNode }) {
  const calm = useCalmMotion();
  return (
    <button type="button" className={styles.chip} aria-pressed={on} onClick={onToggle}>
      <AnimatePresence initial={false}>
        {on && (
          <motion.svg
            key="tick"
            className={styles.tick}
            viewBox="0 0 12 12"
            aria-hidden="true"
            initial={calm ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.tap, ease: ease.snap }}
          >
            <path d="M2 6.5 5 9.5 10 3" />
          </motion.svg>
        )}
      </AnimatePresence>
      {children}
    </button>
  );
}

function Skeleton() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), SKELETON_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!show) return null;
  return (
    <ul className={styles.list} aria-hidden="true" data-testid="skeleton">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className={styles.skeletonRow}>
          <span className={styles.skeletonPlate} />
          <span className={styles.skeletonBars}>
            <span />
            <span />
          </span>
        </li>
      ))}
    </ul>
  );
}

function StallGroups({ stalls, menus, text }: { stalls: StallSummary[]; menus?: Map<string, Menu>; text: string }) {
  const words = useI18n();
  const open = stalls.filter((s) => !stallStatus(s.open_state, words).closed);
  const closed = stalls.filter((s) => stallStatus(s.open_state, words).closed);
  return (
    <>
      {open.length > 0 && <StallList stalls={open} menus={menus} text={text} offset={0} />}
      {closed.length > 0 && (
        <>
          <h2 className={styles.groupTitle}>{words.t('home.closedNow')}</h2>
          <StallList stalls={closed} menus={menus} text={text} offset={open.length} />
        </>
      )}
    </>
  );
}

function StallList({
  stalls,
  menus,
  text,
  offset,
}: {
  stalls: StallSummary[];
  menus?: Map<string, Menu>;
  text: string;
  offset: number;
}) {
  const calm = useCalmMotion();
  return (
    <ul className={styles.list}>
      <AnimatePresence initial={true} mode="popLayout">
        {stalls.map((stall, index) => (
          <motion.li
            key={stall.id}
            layout={calm ? false : 'position'}
            className={styles.row}
            initial={calm ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: calm ? 0 : duration.quick * exitFactor } }}
            transition={{
              duration: calm ? 0 : duration.quick,
              ease: ease.out,
              delay: calm ? 0 : staggerDelay(offset + index),
            }}
          >
            <StallRow stall={stall} matches={text ? matchedDishes(menus?.get(stall.id), text) : null} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/** Available dishes whose names hold every search word, for the "Has:" line. */
function matchedDishes(menu: Menu | undefined, text: string): Highlighted[] | null {
  if (!menu) return null;
  const found = menu.sections
    .flatMap((s) => s.items)
    .filter((i) => i.available)
    .map((i) => highlightWords(i.name, text))
    .filter((h): h is Highlighted => h !== null);
  return found.length ? found : null;
}

function StallRow({ stall, matches }: { stall: StallSummary; matches: Highlighted[] | null }) {
  const words = useI18n();
  const { t } = words;
  const status = stallStatus(stall.open_state, words);
  const detailsId = useId();
  const label = status.text
    ? `${stall.name}, ${status.closed ? `${t('home.closedLabel')}, ` : ''}${status.text}`
    : stall.name;
  const navigate = useNavigate();
  const calm = useCalmMotion();
  const { pathname } = useLocation();
  const [tapped, setTapped] = useState(false);
  // Hidden only while this list leaves for the tapped stall; if the list comes
  // straight back, the plate shows again.
  const handedOver = tapped && pathname === paths.stall(stall.id);

  // A plain tap or Enter also hands over where the plate is on screen, so the
  // stall header's plate can grow from there. The row's own plate hides as the
  // list leaves, so only one plate makes the move.
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (calm || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const plate = e.currentTarget.querySelector<HTMLElement>('[data-plate]');
    const box = plate?.getBoundingClientRect();
    if (!plate || !box) return;
    e.preventDefault();
    setTapped(true);
    const state: SharedPlateState = {
      sharedPlate: stall,
      from: { x: box.left, y: box.top, width: box.width, height: box.height },
    };
    void navigate(paths.stall(stall.id), { state });
  };

  return (
    <Link
      to={paths.stall(stall.id)}
      state={{ sharedPlate: stall } satisfies SharedPlateState}
      onClick={open}
      className={status.closed ? `${styles.rowLink} ${styles.closed}` : styles.rowLink}
      aria-label={label}
      aria-describedby={detailsId}
    >
      <span className={styles.dim}>
        <Plate name={stall.name} imageUrl={stall.image_url} size="row" hidden={handedOver} />
      </span>
      <span className={styles.body}>
        <span className={`${styles.name} ${styles.dim}`} translate="no">
          {stall.name}
        </span>
        <span id={detailsId} className={styles.details}>
          <span className={`${styles.sub} ${styles.dim}`}>
            <span translate="no">{stall.cuisine}</span> ·{' '}
            <Rating avgX100={stall.rating_avg_x100} count={stall.rating_count} />
          </span>
          <span className={`${styles.sub} ${styles.tabular} ${styles.dim}`}>
            {t('common.min', { n: stall.eta_minutes })} ·{' '}
            {t('common.delivery', { fee: formatSen(stall.delivery_fee_sen) })}
          </span>
          {matches && <HasLine matches={matches} />}
          {status.text && (
            <span className={styles.status}>
              {status.closed && <HandTag word="Tutup" />}
              {status.text}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

function HasLine({ matches }: { matches: Highlighted[] }) {
  const shown = matches.slice(0, MATCHES_SHOWN);
  const more = matches.length - shown.length;
  const t = useT();
  return (
    <span className={styles.has}>
      {t('home.has')}{' '}
      {shown.map((parts, i) => (
        <span key={i} translate="no">
          {i > 0 && ', '}
          {parts.map((p, j) =>
            p.hit ? (
              <span key={j} className={styles.hit}>
                {p.text}
              </span>
            ) : (
              p.text
            ),
          )}
        </span>
      ))}
      {more > 0 && t('home.more', { n: more })}
    </span>
  );
}
