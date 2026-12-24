import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import { motion } from 'motion/react';
import { paths } from '../app/paths';
import form from '../components/Form.module.css';
import { Stepper } from '../components/Stepper';
import { useCart, type CartView } from '../features/cart/CartProvider';
import { OrderPad, PadTotals, type PadLine } from '../features/cart/OrderPad';
import { padLines } from '../features/cart/padLines';
import { useI18n, useT } from '../i18n';
import { formErrors } from '../lib/formErrors';
import { stallStatus } from '../lib/labels';
import { formatSen } from '../lib/money';
import { duration, ease, useCalmMotion } from '../motion';
import { Screen } from './Screen';
import styles from './Cart.module.css';

const MAX_QUANTITY = 20;
const NOTE_LENGTH = 140;

/** The cart (FR04, FR05, FR08): one stall's order on its pad, to change before paying. */
export default function Cart() {
  const { status, view, refresh } = useCart();
  const t = useT();
  const stall = view?.menu?.stall;
  const empty = status === 'ready' && view?.cart.lines.length === 0;

  return (
    <Screen narrow title={t('screen.cart')} requirements={['FR04', 'FR05', 'FR08', 'NFR06']} plaque={{ size: 'title' }}>
      {status === 'loading' && (
        <p role="status" className="visually-hidden">
          {t('cart.loading')}
        </p>
      )}
      {status === 'unavailable' && <p className={form.lead}>{t('cart.customersOnly')}</p>}
      {status === 'failed' && (
        <div role="alert">
          <p className={form.problem}>{t('cart.failed')}</p>
          <button type="button" className={form.secondary} onClick={() => void refresh()}>
            {t('common.tryAgain')}
          </button>
        </div>
      )}
      {empty && (
        <>
          <p className={form.lead}>{t('cart.empty')}</p>
          <div>
            <Link to={paths.home} className={form.primary}>
              {t('cart.browse')}
            </Link>
          </div>
        </>
      )}
      {view && !empty && (
        <>
          {stall && (
            <div>
              <Link to={paths.stall(stall.id)} className={styles.back}>
                {t('cart.addMore', { name: stall.name })}
              </Link>
            </div>
          )}
          <FilledCart view={view} />
        </>
      )}
    </Screen>
  );
}

function FilledCart({ view }: { view: CartView }) {
  const { setQuantity, setNote, clear } = useCart();
  const words = useI18n();
  const { t } = words;
  const calm = useCalmMotion();
  const location = useLocation();
  // Coming from the bar at the bottom of a menu, the pad rises from where the bar was.
  const [rises] = useState(() => (location.state as { fromBar?: boolean } | null)?.fromBar === true);
  const fresh = useNavigationType() === 'PUSH';
  const padId = useId();
  const [problem, setProblem] = useState<string>();
  const { pricing, menu } = view;

  async function act(run: () => Promise<void>) {
    setProblem(undefined);
    try {
      await run();
    } catch (error) {
      setProblem(formErrors(error, t).form);
    }
  }

  /** Taking a line off removes the button that was pressed, so focus moves to the pad's heading. */
  function remove(line: PadLine) {
    document.getElementById(padId)?.focus();
    void act(() => setQuantity(line.id, 0));
  }

  const closed = pricing.blockers.includes('stall_closed');
  const soldOut = pricing.blockers.includes('item_unavailable');
  const blocked = closed || soldOut;

  return (
    <>
      {problem && (
        <p role="alert" className={form.problem}>
          {problem}
        </p>
      )}
      <motion.div
        className={styles.pad}
        initial={rises && fresh && !calm ? { y: 160, scaleY: 0.6 } : false}
        animate={{ y: 0, scaleY: 1 }}
        transition={{ duration: duration.base, ease: ease.out }}
      >
        <OrderPad
          title={t('stall.padTitle')}
          titleId={padId}
          stallName={menu?.stall.name}
          label={t('cart.dishes')}
          lines={padLines(view, t, (line) => (
            <LineControls
              line={line}
              onQuantity={(n) => void act(() => setQuantity(line.id, n))}
              onNote={(note) => setNote(line.id, note)}
              onRemove={() => remove(line)}
            />
          ))}
        >
          <PadTotals totals={pricing} />
        </OrderPad>
      </motion.div>
      <div className={styles.clear}>
        <ClearCart onClear={() => void act(clear)} />
      </div>
      <p role="status" className="visually-hidden">
        {t('cart.totalNow', { total: formatSen(pricing.total_sen) })}
      </p>
      <div className={styles.go}>
        {closed && (
          <p className={styles.why}>
            {menu
              ? t('cart.closed', { status: stallStatus(menu.stall.open_state, words).text ?? '' })
              : t('cart.stallGone')}
          </p>
        )}
        {!closed && soldOut && <p className={styles.why}>{t('cart.removeFirst')}</p>}
        {blocked ? (
          <button type="button" className={form.primary} disabled>
            {t('cart.checkout')}
          </button>
        ) : (
          <Link to={paths.checkout} className={form.primary}>
            {t('cart.checkout')}
          </Link>
        )}
      </div>
    </>
  );
}

function LineControls({
  line,
  onQuantity,
  onNote,
  onRemove,
}: {
  line: PadLine;
  onQuantity: (quantity: number) => void;
  onNote: (note: string | null) => Promise<void>;
  onRemove: () => void;
}) {
  const t = useT();
  const [writing, setWriting] = useState(false);
  const [asking, setAsking] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
  const noteButton = useRef<HTMLButtonElement>(null);
  const name = line.name;
  const close = () => {
    setWriting(false);
    requestAnimationFrame(() => noteButton.current?.focus());
  };
  if (asking) {
    return (
      <RemoveAsk
        name={name}
        onRemove={onRemove}
        onKeep={() => {
          setAsking(false);
          requestAnimationFrame(() => controls.current?.querySelector('button')?.focus());
        }}
      />
    );
  }
  return (
    <div ref={controls} className={styles.controls}>
      {!line.problem && (
        <Stepper
          value={line.quantity}
          min={0}
          max={MAX_QUANTITY}
          // Pressing minus once too often must not lose the dish and its choices.
          onChange={(n) => (n === 0 ? setAsking(true) : onQuantity(n))}
          label={t('cart.quantityOf', { name })}
          less={line.quantity === 1 ? t('cart.removeLabel', { name }) : t('cart.less', { name })}
          more={t('cart.more', { name })}
        />
      )}
      {!line.problem && !writing && (
        <button
          ref={noteButton}
          type="button"
          className={form.text}
          onClick={() => setWriting(true)}
          aria-label={t(line.note ? 'cart.editNoteLabel' : 'cart.addNoteLabel', { name })}
        >
          {t(line.note ? 'cart.editNote' : 'cart.addNote')}
        </button>
      )}
      <button
        type="button"
        className={form.textDanger}
        // A dish that can't be ordered any more has nothing to lose, so it goes at once.
        onClick={line.problem ? onRemove : () => setAsking(true)}
        aria-label={t('cart.removeLabel', { name })}
      >
        {t('cart.remove')}
      </button>
      {writing && <NoteForm line={line} onSave={onNote} onDone={close} />}
    </div>
  );
}

/** Asked where the buttons were: a dish taken off loses its options and note (FR08). */
function RemoveAsk({ name, onRemove, onKeep }: { name: string; onRemove: () => void; onKeep: () => void }) {
  const t = useT();
  const id = useId();
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);
  return (
    <motion.div
      role="group"
      aria-labelledby={id}
      className={`${styles.controls} ${styles.asking}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: duration.quick, ease: ease.out }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onKeep();
      }}
    >
      <p id={id} className={styles.ask}>
        {t('cart.removeAsk', { name })}
      </p>
      <button ref={keep} type="button" className={form.text} onClick={onKeep}>
        {t('cart.removeNo')}
      </button>
      <button type="button" className={form.textDanger} onClick={onRemove}>
        {t('cart.removeYes')}
      </button>
    </motion.div>
  );
}

function NoteForm({
  line,
  onSave,
  onDone,
}: {
  line: PadLine;
  onSave: (note: string | null) => Promise<void>;
  onDone: () => void;
}) {
  const t = useT();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState<string>();
  useEffect(() => field.current?.focus(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await onSave(field.current!.value.trim() || null);
      onDone();
    } catch (e) {
      setError(formErrors(e, t).form);
    }
  }
  return (
    <form className={styles.note} onSubmit={submit}>
      <label htmlFor={id}>{t('cart.noteFor', { name: line.name })}</label>
      <span id={`${id}-hint`} className={styles.hint}>
        {t('cart.noteHint', { n: NOTE_LENGTH })}
      </span>
      <textarea
        ref={field}
        id={id}
        rows={2}
        maxLength={NOTE_LENGTH}
        defaultValue={line.note ?? ''}
        aria-describedby={`${id}-hint`}
      />
      {error && (
        <p role="alert" className={form.problem}>
          {error}
        </p>
      )}
      <div className={form.actions}>
        <button type="submit" className={form.secondary}>
          {t('cart.saveNote')}
        </button>
        <button type="button" className={form.text} onClick={onDone}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
}

/** Clearing can't be undone, so it asks first. */
function ClearCart({ onClear }: { onClear: () => void }) {
  const t = useT();
  const id = useId();
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const open = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) keep.current?.focus();
  }, [asking]);
  if (!asking) {
    return (
      <button ref={open} type="button" className={form.textDanger} onClick={() => setAsking(true)}>
        {t('cart.clear')}
      </button>
    );
  }
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className={styles.ask}>
        {t('cart.clearAsk')}
      </p>
      <button type="button" className={form.textDanger} onClick={onClear}>
        {t('cart.clear')}
      </button>
      <button
        ref={keep}
        type="button"
        className={form.text}
        onClick={() => {
          setAsking(false);
          requestAnimationFrame(() => open.current?.focus());
        }}
      >
        {t('cart.keep')}
      </button>
    </div>
  );
}
