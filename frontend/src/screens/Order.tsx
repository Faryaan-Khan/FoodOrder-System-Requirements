import { useId, useState } from 'react';
import { Link, useLocation, useNavigationType, useParams } from 'react-router';
import { motion } from 'motion/react';
import { paths } from '../app/paths';
import form from '../components/Form.module.css';
import type { Order as OrderRecord } from '../engine/contract';
import { SignedIn } from '../features/auth/SignedIn';
import { OrderPad, PadTotals } from '../features/cart/OrderPad';
import { useEngineData } from '../hooks/useEngineData';
import { useI18n, useT } from '../i18n';
import { timeOfDay } from '../lib/labels';
import { duration, ease, useCalmMotion } from '../motion';
import { Screen } from './Screen';
import styles from './Order.module.css';

/** One order: its number, when it should arrive and the copy of what was ordered (FR05 fit 3). */
export default function Order() {
  const t = useT();
  const { orderId = '' } = useParams();
  return <SignedIn title={t('screen.order')}>{() => <OrderPage key={orderId} orderId={orderId} />}</SignedIn>;
}

function OrderPage({ orderId }: { orderId: string }) {
  const { t, locale } = useI18n();
  const order = useEngineData(
    `order:${orderId}`,
    (e) => e.getOrder(orderId),
    (e) => e.type === 'order.status_changed' && e.order.id === orderId,
  );
  const location = useLocation();
  const [justPlaced] = useState(() => (location.state as { placed?: boolean } | null)?.placed === true);

  if (!order.data) {
    return (
      <Screen narrow title={t('screen.order')} requirements={['FR05']} plaque={{ size: 'title' }}>
        {order.error ? (
          <>
            <p className={form.lead}>{t('order.notFound')}</p>
            <div>
              <Link to={paths.orders} className={form.secondary}>
                {t('screen.orders')}
              </Link>
            </div>
          </>
        ) : (
          <p role="status" className="visually-hidden">
            {t('order.loading')}
          </p>
        )}
      </Screen>
    );
  }

  const data = order.data;
  const { address } = data;
  return (
    <Screen
      narrow
      title={t('order.number', { number: data.number })}
      requirements={['FR05', 'FR09']}
      plaque={{
        size: 'title',
        meta: <p>{t('order.arrives', { time: timeOfDay(data.estimated_delivery_at, locale) })}</p>,
      }}
    >
      <p role="status" className={justPlaced ? `${form.done} ${styles.sent}` : 'visually-hidden'}>
        {justPlaced && t('order.sent', { stall: data.stall_name })}
      </p>
      <Copy order={data} tears={justPlaced} />
      <dl className={styles.facts}>
        <div>
          <dt>{t('order.to')}</dt>
          <dd>
            {address.label}
            <br />
            {[address.line1, address.line2, `${address.postcode} ${address.city}`].filter(Boolean).join(', ')}
          </dd>
        </div>
        <div>
          <dt>{t('order.payment')}</dt>
          <dd>{t(data.payment.method === 'cash_on_delivery' ? 'order.payCash' : 'order.payCard')}</dd>
        </div>
      </dl>
      <div className={form.actions}>
        <Link to={paths.home} className={form.secondary}>
          {t('stall.allStalls')}
        </Link>
        <Link to={paths.orders} className={form.text}>
          {t('screen.orders')}
        </Link>
      </div>
    </Screen>
  );
}

/** Right after ordering, the top sheet tears off the pad and leaves the blue carbon copy. */
function Copy({ order, tears }: { order: OrderRecord; tears: boolean }) {
  const t = useT();
  const id = useId();
  const calm = useCalmMotion();
  const fresh = useNavigationType() !== 'POP';
  const [torn, setTorn] = useState(!tears || !fresh || calm);
  const pad = {
    stallName: order.stall_name,
    label: t('cart.dishes'),
    lines: order.lines.map((line, i) => ({
      id: String(i),
      name: line.name,
      options: line.option_names,
      quantity: line.quantity,
      total: line.line_total_sen,
      note: line.note,
    })),
    children: <PadTotals totals={order} />,
  };
  return (
    <div className={styles.copy}>
      <OrderPad {...pad} title={t('order.copy')} titleId={id} carbon />
      {!torn && (
        <motion.div
          className={styles.topSheet}
          aria-hidden="true"
          inert
          initial={{ y: 0, rotate: 0, opacity: 1 }}
          animate={{ y: -120, rotate: -5, opacity: 0 }}
          transition={{ duration: duration.route, delay: duration.quick, ease: ease.inOut }}
          onAnimationComplete={() => setTorn(true)}
        >
          <OrderPad {...pad} title={t('stall.padTitle')} titleId={`${id}-top`} />
        </motion.div>
      )}
    </div>
  );
}
