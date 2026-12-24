import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigationType, useParams } from 'react-router';
import { motion } from 'motion/react';
import type { EngineEvent, Menu, MenuItem, StallSummary } from '../engine/contract';
import { useEngineData } from '../hooks/useEngineData';
import { isNewStall, stallStatus } from '../lib/labels';
import { plateFrom, sharedStall, type PlateRect } from '../lib/sharedPlate';
import { formatSen } from '../lib/money';
import { useI18n, useT } from '../i18n';
import { duration, ease, useCalmMotion } from '../motion';
import { paths } from '../app/paths';
import { DietTags } from '../components/DietTags';
import { SAMPLE_ART_PREFIX, fullPictureUrl, pictureCredit, pictureUrl } from '../components/dishArt';
import form from '../components/Form.module.css';
import { HandTag } from '../components/HandTag';
import { Plate } from '../components/Plate';
import { PhotoViewer } from '../components/PhotoViewer';
import { PriceLine } from '../components/PriceLine';
import { Rating } from '../components/Rating';
import { CartBar } from '../features/cart/CartBar';
import { useCart } from '../features/cart/CartProvider';
import { OrderPad } from '../features/cart/OrderPad';
import { padLines } from '../features/cart/padLines';
import { Screen } from './Screen';
import styles from './Stall.module.css';

/**
 * One stall's menu (FR03, NFR10): its sections in a bar that stays in reach,
 * and every dish as a row with its price. Sold-out dishes stay on the menu,
 * marked and not tappable.
 */
export default function Stall() {
  const { stallId = '' } = useParams();
  const location = useLocation();
  const navigation = useNavigationType();
  // The stall row that was tapped, if any: read once, so the header can be
  // drawn on the first frame. The plate only moves on a fresh tap, not when
  // Back, Forward or a reload brings back the old history entry.
  const t = useT();
  const [handed] = useState(() => sharedStall(location.state, stallId));
  const [from] = useState(() => (navigation === 'PUSH' ? plateFrom(location.state) : null));
  const menu = useEngineData(
    `menu:${stallId}`,
    (engine) => engine.getMenu(stallId),
    (e: EngineEvent) =>
      (e.type === 'menu.changed' && e.stall_id === stallId) ||
      (e.type === 'stall.changed' && e.stall_id === stallId) ||
      e.type === 'settings.changed',
  );

  if (menu.error?.code === 'not_found') {
    return (
      <Screen title={t('stall.notFound')} requirements={['FR03']}>
        <p className={styles.note}>{t('stall.gone')}</p>
        <Link to={paths.home} className={styles.back}>
          {t('stall.backAll')}
        </Link>
      </Screen>
    );
  }

  const problem = menu.error && (
    <div className={styles.problem} role="alert">
      <p>{t('stall.menuFailed')}</p>
      <button type="button" className={styles.textButton} onClick={menu.reload}>
        {t('common.tryAgain')}
      </button>
    </div>
  );
  const loading = !menu.data && !menu.error && (
    <p role="status" className="visually-hidden">
      {t('stall.loading')}
    </p>
  );

  const stall = menu.data?.stall ?? handed;
  if (!stall) {
    return (
      <Screen title={t('stall.menuTitle')} requirements={['FR03']}>
        {problem}
        {loading}
      </Screen>
    );
  }
  return (
    <StallScreen stall={stall} arrivedWithPlate={navigation === 'PUSH' && handed !== null} from={from}>
      {problem}
      {loading}
      {menu.data && <MenuSections menu={menu.data} />}
      <CartBar />
    </StallScreen>
  );
}

/**
 * The stall's signboard and the parts that need only the stall itself, so it
 * can show at once from the row that was tapped while the menu loads.
 */
function StallScreen({
  stall,
  arrivedWithPlate,
  from,
  children,
}: {
  stall: StallSummary;
  arrivedWithPlate: boolean;
  from: PlateRect | null;
  children: ReactNode;
}) {
  const words = useI18n();
  const { t } = words;
  const status = stallStatus(stall.open_state, words);
  const fullPhoto = pictureUrl(stall.image_url) ? fullPictureUrl(stall.image_url) : null;
  const ownPhoto = stall.image_url && !stall.image_url.startsWith(SAMPLE_ART_PREFIX) ? stall.image_url : null;
  const [viewing, setViewing] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const plateButton = useRef<HTMLButtonElement>(null);
  const bannerButton = useRef<HTMLButtonElement>(null);
  const openFrom = (button: HTMLButtonElement | null) => {
    opener.current = button;
    setViewing(true);
  };
  const plate = <Plate name={stall.name} imageUrl={stall.image_url} size="header" from={from} />;
  return (
    <Screen
      title={stall.name}
      entered
      requirements={['FR03', 'FR13', 'FR17', 'NFR10']}
      fadeAroundBadge={arrivedWithPlate}
      plaque={{
        size: 'title',
        // Tapping the plate opens the stall's photo full size, so people can see the food.
        badge: fullPhoto ? (
          <button
            ref={plateButton}
            type="button"
            className={styles.plateButton}
            aria-label={t('photo.open', { name: stall.name })}
            onClick={() => openFrom(plateButton.current)}
          >
            {plate}
          </button>
        ) : (
          plate
        ),
        meta: (
          <>
            <p>
              <span translate="no">{stall.cuisine}</span>,{' '}
              <Rating avgX100={stall.rating_avg_x100} count={stall.rating_count} isNew={isNewStall(stall.joined_at)} />
            </p>
            <p>{t('common.etaFee', { n: stall.eta_minutes, fee: formatSen(stall.delivery_fee_sen) })}</p>
            {!status.closed && status.text && (
              <p className={status.closingSoon ? styles.soon : undefined}>{status.text}</p>
            )}
          </>
        ),
      }}
    >
      {status.closed && (
        <p className={styles.closedNote}>
          <HandTag word="Tutup" />
          {stall.open_state.kind === 'paused'
            ? t('stall.pausedNote')
            : t('stall.closedNote', { status: status.text ?? '' })}
        </p>
      )}
      {/* An owner's own photo runs wide here; a sample stall's small shipped photo stays on its plate. */}
      {ownPhoto && (
        <button
          ref={bannerButton}
          type="button"
          className={styles.photoButton}
          aria-label={t('photo.open', { name: stall.name })}
          onClick={() => openFrom(bannerButton.current)}
        >
          <img src={ownPhoto} alt="" className={styles.photo} />
        </button>
      )}
      {viewing && fullPhoto && (
        <PhotoViewer
          src={fullPhoto}
          alt={t('photo.alt', { name: stall.name })}
          credit={pictureCredit(stall.image_url)}
          opener={opener}
          onClose={() => setViewing(false)}
        />
      )}
      <Link to={paths.home} className={styles.back}>
        {t('stall.allStalls')}
      </Link>
      {children}
    </Screen>
  );
}

function MenuSections({ menu }: { menu: Menu }) {
  const t = useT();
  const sections = menu.sections.filter((s) => s.items.length > 0);
  const [current, setCurrent] = useCurrentSection(sections);
  const links = sections.map((s) => ({ id: s.id, name: s.name }));
  return (
    // From 1024px: section links in a rail on the left, dishes in the middle, the order pad on the right.
    <div className={sections.length > 1 ? styles.menuLayout : `${styles.menuLayout} ${styles.noRail}`}>
      {sections.length > 1 && <SectionLinks sections={links} current={current} onPick={setCurrent} variant="rail" />}
      <div className={styles.dishes}>
        {sections.length > 1 && <SectionLinks sections={links} current={current} onPick={setCurrent} variant="bar" />}
        {sections.length === 0 && <p className={styles.note}>{t('stall.noMenu')}</p>}
        {sections.map((section) => (
          <section
            key={section.id}
            id={`section-${section.id}`}
            aria-labelledby={`h-${section.id}`}
            className={styles.section}
          >
            <h2 id={`h-${section.id}`} className={styles.sectionTitle} tabIndex={-1} translate="no">
              {section.name}
            </h2>
            <ul className={styles.items}>
              {section.items.map((item) => (
                <li key={item.id}>
                  <ItemRow item={item} stallId={menu.stall.id} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <PadBeside stallName={menu.stall.name} />
    </div>
  );
}

/** The order so far, on the pad beside the menu from 1024px. Phones have the cart bar instead. */
function PadBeside({ stallName }: { stallName: string }) {
  const { view, status } = useCart();
  const t = useT();
  const id = useId();
  if (status === 'unavailable') return null;
  const lines = view ? padLines(view, t) : [];
  return (
    <aside className={styles.pad} aria-labelledby={id}>
      <OrderPad
        title={t('stall.padTitle')}
        titleId={id}
        stallName={lines.length > 0 ? view?.menu?.stall.name : stallName}
        lines={lines}
        label={t('cart.dishes')}
      >
        {view && lines.length > 0 ? (
          <>
            <PriceLine name={t('cart.subtotal')} sen={view.pricing.subtotal_sen} />
            <Link to={paths.cart} className={`${form.primary} ${styles.padButton}`}>
              {t('cart.see')}
            </Link>
          </>
        ) : (
          <p className={styles.padEmpty}>{t('stall.padEmpty')}</p>
        )}
      </OrderPad>
    </aside>
  );
}

function ItemRow({ item, stallId }: { item: MenuItem; stallId: string }) {
  const t = useT();
  const content = (
    <>
      <span className={styles.itemText}>
        <span className={styles.itemName} translate="no">
          {item.name}
        </span>
        {item.description && (
          <span className={styles.description} translate="no">
            {item.description}
          </span>
        )}
        <DietTags tags={item.tags} />
        {!item.available && (
          <span className={styles.soldOut}>
            <HandTag word="Habis" />
            {t('stall.soldOut')}
          </span>
        )}
      </span>
      <span className={styles.itemSide}>
        {item.image_url && <img src={item.image_url} alt="" className={styles.thumb} />}
        <span className={item.available ? styles.price : `${styles.price} ${styles.struck}`}>
          {formatSen(item.price_sen)}
        </span>
      </span>
    </>
  );
  if (!item.available) {
    return (
      <div className={`${styles.item} ${styles.unavailable}`} aria-disabled="true">
        {content}
      </div>
    );
  }
  return (
    <Link to={paths.item(stallId, item.id)} state={{ fromMenu: true }} className={styles.item}>
      {content}
    </Link>
  );
}

/** The section being read, from where the sections sit on screen. */
function useCurrentSection(sections: { id: string }[]) {
  const [current, setCurrent] = useState(sections[0]?.id);
  const ids = sections.map((s) => s.id).join(',');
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
    for (const id of ids.split(',')) {
      const el = document.getElementById(`section-${id}`);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [ids]);
  return [current, setCurrent] as const;
}

/**
 * Section names as links. On phones and the 720px column they sit in a bar
 * that sticks under the top of the screen, with a green line that slides to
 * the section you are reading. From 1024px they stand in a rail on the left,
 * the current one in bold tile green with an underline. Only one of the two
 * shows at a time.
 */
function SectionLinks({
  sections,
  current,
  onPick,
  variant,
}: {
  sections: { id: string; name: string }[];
  current: string | undefined;
  onPick: (id: string) => void;
  variant: 'bar' | 'rail';
}) {
  const calm = useCalmMotion();
  const t = useT();
  return (
    <nav aria-label={t('stall.sections')} className={variant === 'bar' ? styles.bar : styles.rail}>
      <ul>
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#section-${s.id}`}
              aria-current={current === s.id ? 'location' : undefined}
              translate="no"
              onClick={(e) => {
                e.preventDefault();
                onPick(s.id);
                const target = document.getElementById(`section-${s.id}`);
                target?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
                target?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
              }}
            >
              {s.name}
              {variant === 'bar' && current === s.id && (
                <motion.span
                  layoutId="section-line"
                  className={styles.line}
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
