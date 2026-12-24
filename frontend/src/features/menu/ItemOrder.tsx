import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import form from '../../components/Form.module.css';
import { PriceLine } from '../../components/PriceLine';
import { Stepper } from '../../components/Stepper';
import type { Menu, MenuItem, OptionGroup } from '../../engine/contract';
import { isEngineError } from '../../engine/host';
import { useI18n, useT, type Translate } from '../../i18n';
import { formErrors } from '../../lib/formErrors';
import { stallStatus } from '../../lib/labels';
import { formatSen } from '../../lib/money';
import { useCart } from '../cart/CartProvider';
import styles from './ItemOrder.module.css';

const MAX_QUANTITY = 20;
const NOTE_LENGTH = 140;
const NONE = '';

/** "Pick 1", "Optional, up to 2", "Pick 1 to 3" for an option group (FR04). */
function groupRule(t: Translate, group: OptionGroup): string {
  if (group.min_select === 0)
    return group.max_select === 1 ? t('item.optional') : t('item.optionalUpTo', { max: group.max_select });
  if (group.min_select === group.max_select) return t('item.pick', { n: group.min_select });
  return t('item.pickRange', { min: group.min_select, max: group.max_select });
}

/**
 * Choosing how a dish is made and adding it to the cart (FR04, FR13). Add stays
 * off until every required group has its choices and says which one is
 * missing. A cart from another stall is only replaced after asking.
 */
export function ItemOrder({ item, menu }: { item: MenuItem; menu: Menu }) {
  const words = useI18n();
  const { t } = words;
  const { status, view, add } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const noteField = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const noteId = useId();
  const whyId = useId();

  // The menu can change while this is open, so only choices still on it count.
  const chosen = item.option_groups.map((group) => ({
    group,
    choices: group.choices.filter((c) => picked[group.id]?.includes(c.id)),
  }));
  const missing = chosen.find(({ group, choices }) => choices.length < group.min_select)?.group;
  const unit = chosen.reduce(
    (sum, { choices }) => choices.reduce((s, c) => s + c.price_delta_sen, sum),
    item.price_sen,
  );
  const stall = menu.stall;
  const open = stall.open_state.kind === 'open';
  const why = !item.available
    ? t('item.soldOutToday')
    : !open
      ? t('item.closed', { status: stallStatus(stall.open_state, words).text ?? '' })
      : status === 'unavailable'
        ? t('cart.customersOnly')
        : missing
          ? t('item.needPick', { group: missing.name })
          : null;

  async function put(replace: boolean) {
    setBusy(true);
    setProblem(undefined);
    try {
      await add({
        item_id: item.id,
        option_ids: chosen.flatMap(({ choices }) => choices.map((c) => c.id)),
        quantity,
        note: noteField.current?.value.trim() || null,
        replace_other_stall: replace,
      });
    } catch (error) {
      setBusy(false);
      if (isEngineError(error) && error.code === 'cart_other_stall') setAsking(true);
      else {
        setAsking(false);
        setProblem(formErrors(error, t).form);
      }
      return;
    }
    // Back to the place on the menu they came from, to pick the next dish.
    if ((location.state as { fromMenu?: boolean } | null)?.fromMenu) void navigate(-1);
    else void navigate(paths.stall(stall.id));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (why || busy) return;
    const other = view && view.cart.lines.length > 0 && view.cart.stall_id !== stall.id;
    if (other) setAsking(true);
    else void put(false);
  }

  return (
    <form onSubmit={submit} className={styles.form} aria-label={t('item.formLabel', { name: item.name })}>
      {item.option_groups.map((group) => (
        <Options
          key={group.id}
          group={group}
          picked={picked[group.id] ?? []}
          onPick={(ids) => setPicked((all) => ({ ...all, [group.id]: ids }))}
        />
      ))}
      <div className={styles.noteField}>
        <label htmlFor={noteId}>{t('item.note')}</label>
        <span id={`${noteId}-hint`} className={styles.hint}>
          {t('cart.noteHint', { n: NOTE_LENGTH })}
        </span>
        <input ref={noteField} id={noteId} maxLength={NOTE_LENGTH} aria-describedby={`${noteId}-hint`} />
      </div>
      <div className={styles.bar}>
        {problem && (
          <p role="alert" className={form.problem}>
            {problem}
          </p>
        )}
        {asking ? (
          <ReplaceAsk
            from={view?.menu?.stall.name}
            busy={busy}
            onReplace={() => void put(true)}
            onKeep={() => {
              setAsking(false);
              requestAnimationFrame(() => addButton.current?.focus());
            }}
          />
        ) : (
          <>
            {why && (
              <p id={whyId} className={styles.why}>
                {why}
              </p>
            )}
            <div className={styles.addRow}>
              <Stepper
                value={quantity}
                min={1}
                max={MAX_QUANTITY}
                onChange={setQuantity}
                label={t('cart.quantityOf', { name: item.name })}
                less={t('cart.less', { name: item.name })}
                more={t('cart.more', { name: item.name })}
              />
              <button
                ref={addButton}
                type="submit"
                className={`${form.primary} ${styles.add}`}
                disabled={why !== null || busy}
                aria-describedby={why ? whyId : undefined}
              >
                {t('item.add', { n: quantity, price: formatSen(unit * quantity) })}
              </button>
            </div>
          </>
        )}
      </div>
    </form>
  );
}

/** One option group: radio buttons when only one can be picked, tick boxes otherwise. */
function Options({ group, picked, onPick }: { group: OptionGroup; picked: string[]; onPick: (ids: string[]) => void }) {
  const t = useT();
  const fullId = useId();
  const single = group.max_select === 1;
  const full = !single && picked.length >= group.max_select && picked.length < group.choices.length;
  const toggle = (id: string) => onPick(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
  return (
    <fieldset className={styles.group} aria-describedby={full ? fullId : undefined}>
      <legend>
        <h2 className={styles.groupTitle}>
          <span translate="no">{group.name}</span> <span className={styles.rule}>{groupRule(t, group)}</span>
        </h2>
      </legend>
      {group.choices.map((choice) => {
        const on = picked.includes(choice.id);
        return (
          <label key={choice.id} className={styles.choice}>
            <input
              type={single ? 'radio' : 'checkbox'}
              name={group.id}
              checked={on}
              disabled={full && !on}
              onChange={() => (single ? onPick([choice.id]) : toggle(choice.id))}
            />
            {choice.price_delta_sen > 0 ? (
              <PriceLine name={<span translate="no">{choice.name}</span>} sen={choice.price_delta_sen} plus />
            ) : (
              <span translate="no">{choice.name}</span>
            )}
          </label>
        );
      })}
      {single && group.min_select === 0 && (
        <label className={styles.choice}>
          <input type="radio" name={group.id} value={NONE} checked={picked.length === 0} onChange={() => onPick([])} />
          <span>{t('item.none')}</span>
        </label>
      )}
      <p role="status" id={fullId} className={full ? styles.full : 'visually-hidden'}>
        {full && t('item.full', { max: group.max_select })}
      </p>
    </fieldset>
  );
}

/** A cart holds one stall's dishes, so a dish from another stall starts it again (FR04 fit 5). */
function ReplaceAsk({
  from,
  busy,
  onReplace,
  onKeep,
}: {
  from?: string;
  busy: boolean;
  onReplace: () => void;
  onKeep: () => void;
}) {
  const t = useT();
  const id = useId();
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className={styles.why}>
        {from ? t('item.replaceAsk', { name: from }) : t('item.replaceAskGone')}
      </p>
      <div className={form.actions}>
        <button type="button" className={form.primary} disabled={busy} onClick={onReplace}>
          {t('item.replace')}
        </button>
        <button ref={keep} type="button" className={form.text} onClick={onKeep}>
          {t('item.keepCart')}
        </button>
      </div>
    </div>
  );
}
