import { useId, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useEngineState } from '../app/EngineProvider';
import { paths } from '../app/paths';
import { Field } from '../components/Field';
import form from '../components/Form.module.css';
import type { Address, CheckoutBlocker, PaymentMethod, Session } from '../engine/contract';
import { isEngineError } from '../engine/host';
import { AddressForm } from '../features/account/AddressForm';
import { SignedIn } from '../features/auth/SignedIn';
import { useCart, type CartView } from '../features/cart/CartProvider';
import { OrderPad, PadTotals } from '../features/cart/OrderPad';
import { padLines } from '../features/cart/padLines';
import { badCardFields, loadCardChecks, type CardField } from '../features/checkout/cardCheck';
import { useEngineData } from '../hooks/useEngineData';
import { useFocusFirstError } from '../hooks/useFocusFirstError';
import { useT, type MessageKey } from '../i18n';
import { formErrors, noErrors, type FormErrors } from '../lib/formErrors';
import { formatSen } from '../lib/money';
import { Screen } from './Screen';
import styles from './Checkout.module.css';

const CARD_HELP: Record<CardField, MessageKey> = {
  number: 'pay.badNumber',
  expiry: 'pay.badExpiry',
  cvv: 'pay.badCvv',
};

/** Where to deliver, how to pay, and placing the order (FR05, FR09, FR11). */
export default function Checkout() {
  const t = useT();
  return <SignedIn title={t('screen.checkout')}>{(session) => <CheckoutPage session={session} />}</SignedIn>;
}

function CheckoutPage({ session }: { session: Session }) {
  const { status, view } = useCart();
  const t = useT();
  const customer = session.account.role === 'customer';
  return (
    <Screen title={t('screen.checkout')} requirements={['FR05', 'FR09', 'FR11', 'NFR04']} plaque={{ size: 'title' }}>
      <Link to={paths.cart} className={styles.back}>
        {t('checkout.back')}
      </Link>
      {!customer || status === 'unavailable' ? (
        <p className={form.lead}>{t('cart.customersOnly')}</p>
      ) : status === 'failed' ? (
        <p role="alert" className={form.problem}>
          {t('cart.failed')}
        </p>
      ) : view ? (
        <Ready view={view} accountId={session.account.id} />
      ) : (
        <p role="status" className="visually-hidden">
          {t('cart.loading')}
        </p>
      )}
    </Screen>
  );
}

function Ready({ view, accountId }: { view: CartView; accountId: string }) {
  const engine = useEngineState();
  const { refresh } = useCart();
  const navigate = useNavigate();
  const t = useT();
  const payId = useId();
  const padId = useId();
  const whyId = useId();
  const addresses = useEngineData(`addresses:${accountId}`, (e) => e.listAddresses());
  const [pickedId, setPickedId] = useState<string>();
  const [method, setMethod] = useState<PaymentMethod>('cash_on_delivery');
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const payForm = useFocusFirstError(errors);
  const [placing, setPlacing] = useState(false);
  // One key for this visit: pressing twice, or again after a lost answer, still makes one order.
  const [key] = useState(() => crypto.randomUUID());
  const { pricing } = view;
  const empty = view.cart.lines.length === 0;
  // The total shown when the page opened. A price can change while it is open, and that must be said.
  const [firstTotal] = useState(pricing.total_sen);
  const changed = !empty && pricing.total_sen !== firstTotal;

  const list = addresses.data ?? [];
  const address = list.find((a) => a.id === pickedId) ?? list.find((a) => a.is_default) ?? list[0];
  const why = whyNot(pricing.blockers, address !== undefined);

  async function place(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (engine.status !== 'ready' || !address || why || placing) return;
    const data = new FormData(event.currentTarget);
    setPlacing(true);
    setErrors(noErrors);
    try {
      if (method === 'card_simulated') {
        const text = (name: string) => String(data.get(name) ?? '');
        const bad = await badCardFields({ number: text('number'), expiry: text('expiry'), cvv: text('cvv') });
        if (bad.length > 0) {
          setErrors({ fields: Object.fromEntries(bad.map((f) => [f, t(CARD_HELP[f])])) });
          setPlacing(false);
          return;
        }
      }
      // The engine only learns the method, never the card (NFR04).
      const order = await engine.engine.placeOrder({
        address_id: address.id,
        payment: { method },
        expected_total_sen: pricing.total_sen,
        idempotency_key: key,
      });
      void navigate(paths.order(order.id), { replace: true, state: { placed: true } });
      void refresh();
    } catch (error) {
      await refresh();
      setPlacing(false);
      // A new price shows as the changed total, in its own message.
      if (isEngineError(error) && error.code === 'price_changed') return;
      if (isEngineError(error)) setErrors(formErrors(error, t));
      else setErrors({ form: t('error.internal'), fields: {} });
    }
  }

  return (
    <div className={styles.layout} aria-busy={placing}>
      <div className={placing ? `${styles.details} ${styles.dim}` : styles.details}>
        <Where
          addresses={addresses.data}
          chosen={address?.id}
          onPick={setPickedId}
          onAdd={async (input) => {
            if (engine.status !== 'ready') return;
            const added = await engine.engine.addAddress(input);
            setPickedId(added.id);
            addresses.reload();
            await refresh();
          }}
        />
        <form id={payId} ref={payForm} onSubmit={(e) => void place(e)} noValidate autoComplete="off">
          <fieldset className={styles.choices}>
            <legend>{t('pay.title')}</legend>
            <Choice
              name="method"
              checked={method === 'cash_on_delivery'}
              onPick={() => setMethod('cash_on_delivery')}
              title={t('pay.cash')}
              detail={t('pay.cashText')}
            />
            <Choice
              name="method"
              checked={method === 'card_simulated'}
              onPick={() => {
                setMethod('card_simulated');
                // Fetched now so the check is ready by the time the card is typed; place() reports a failure.
                loadCardChecks().catch(() => {});
              }}
              title={t('pay.card')}
              detail={t('pay.cardText')}
            />
          </fieldset>
          {method === 'card_simulated' && <CardFields errors={errors} />}
        </form>
      </div>
      <section className={styles.pad} aria-labelledby={padId}>
        <OrderPad
          title={t('stall.padTitle')}
          titleId={padId}
          stallName={view.menu?.stall.name}
          lines={padLines(view, t)}
          label={t('cart.dishes')}
        >
          {empty ? <p>{t('stall.padEmpty')}</p> : <PadTotals totals={pricing} />}
        </OrderPad>
      </section>
      <div className={styles.place}>
        {changed && (
          <p role="alert" className={form.problem}>
            {t('checkout.priceChanged', { total: formatSen(pricing.total_sen) })}
          </p>
        )}
        {errors.form && (
          <p role="alert" className={form.problem}>
            {errors.form}
          </p>
        )}
        {why && addresses.data && !placing && (
          <p id={whyId} className={styles.why}>
            {t(why)}
          </p>
        )}
        <button
          type="submit"
          form={payId}
          className={form.primary}
          disabled={why !== null || placing}
          aria-describedby={why ? whyId : undefined}
        >
          {placing ? t('checkout.placing') : t('checkout.place', { total: formatSen(pricing.total_sen) })}
        </button>
      </div>
    </div>
  );
}

/** Why the order can't be placed yet, most important first (FR05 fit 1). */
function whyNot(blockers: CheckoutBlocker[], hasAddress: boolean): MessageKey | null {
  if (blockers.includes('empty_cart')) return 'checkout.needDish';
  if (blockers.includes('stall_closed')) return 'error.stall_closed';
  if (blockers.includes('item_unavailable')) return 'checkout.needChange';
  if (!hasAddress) return 'checkout.needAddress';
  return null;
}

function Where({
  addresses,
  chosen,
  onPick,
  onAdd,
}: {
  addresses: Address[] | undefined;
  chosen: string | undefined;
  onPick: (id: string) => void;
  onAdd: (input: Parameters<Parameters<typeof AddressForm>[0]['onSave']>[0]) => Promise<void>;
}) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  if (!addresses) return null;
  return (
    <div className={styles.where}>
      <fieldset className={styles.choices}>
        <legend>{t('checkout.where')}</legend>
        {addresses.length === 0 && !adding && <p className={styles.none}>{t('checkout.noAddress')}</p>}
        {addresses.map((a) => (
          <Choice
            key={a.id}
            name="address"
            checked={a.id === chosen}
            onPick={() => onPick(a.id)}
            title={a.label}
            detail={[a.line1, a.line2, `${a.postcode} ${a.city}`].filter(Boolean).join(', ')}
          />
        ))}
      </fieldset>
      {adding ? (
        <AddressForm
          title={t('addr.add')}
          firstOne={addresses.length === 0}
          onCancel={() => setAdding(false)}
          onSave={async (input) => {
            await onAdd(input);
            setAdding(false);
          }}
        />
      ) : (
        <button
          type="button"
          className={addresses.length === 0 ? form.secondary : form.text}
          onClick={() => setAdding(true)}
        >
          {t('addr.add')}
        </button>
      )}
    </div>
  );
}

function Choice({
  name,
  checked,
  onPick,
  title,
  detail,
}: {
  name: string;
  checked: boolean;
  onPick: () => void;
  title: string;
  detail: string;
}) {
  const id = useId();
  return (
    <div className={styles.choice}>
      <input id={id} type="radio" name={name} checked={checked} onChange={onPick} aria-describedby={`${id}-more`} />
      <label htmlFor={id}>{title}</label>
      <p id={`${id}-more`}>{detail}</p>
    </div>
  );
}

/**
 * The practice card form (FR09). The fields are never put in state, stored or
 * logged: they are read once when the order is placed and checked on this page.
 */
function CardFields({ errors }: { errors: FormErrors }) {
  const t = useT();
  return (
    <div className={styles.card} role="group" aria-label={t('pay.cardGroup')}>
      <p className={styles.practice}>{t('pay.practice')}</p>
      <Field
        label={t('pay.number')}
        name="number"
        inputMode="numeric"
        autoComplete="off"
        maxLength={23}
        error={errors.fields.number}
      />
      <div className={styles.small}>
        <Field
          label={t('pay.expiry')}
          hint={t('pay.expiryHint')}
          name="expiry"
          autoComplete="off"
          maxLength={7}
          error={errors.fields.expiry}
        />
        <Field
          label={t('pay.cvv')}
          hint={t('pay.cvvHint')}
          name="cvv"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          error={errors.fields.cvv}
        />
      </div>
    </div>
  );
}
