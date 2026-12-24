import { Link } from 'react-router';
import { paths } from '../app/paths';
import form from '../components/Form.module.css';
import type { Session } from '../engine/contract';
import { SignedIn } from '../features/auth/SignedIn';
import { useEngineData } from '../hooks/useEngineData';
import { useI18n, useT } from '../i18n';
import { dayAndTime } from '../lib/labels';
import { formatSen } from '../lib/money';
import { Screen } from './Screen';
import styles from './Orders.module.css';

/** Every order this account placed, newest first (FR05 fit 4). Ordering again joins it in v0.6.0 (FR10). */
export default function Orders() {
  const t = useT();
  return <SignedIn title={t('screen.orders')}>{(session) => <OrderList session={session} />}</SignedIn>;
}

function OrderList({ session }: { session: Session }) {
  const { t, locale } = useI18n();
  const customer = session.account.role === 'customer';
  const orders = useEngineData(
    customer ? `orders:${session.account.id}` : null,
    (e) => e.listMyOrders(),
    (e) => e.type === 'order.placed' || e.type === 'order.status_changed',
  );
  return (
    <Screen narrow title={t('screen.orders')} requirements={['FR05', 'FR10']} plaque={{ size: 'title' }}>
      {!customer && <p className={form.lead}>{t('cart.customersOnly')}</p>}
      {customer && orders.loading && !orders.data && (
        <p role="status" className="visually-hidden">
          {t('orders.loading')}
        </p>
      )}
      {orders.error && (
        <div role="alert">
          <p className={form.problem}>{t('orders.failed')}</p>
          <button type="button" className={form.secondary} onClick={orders.reload}>
            {t('common.tryAgain')}
          </button>
        </div>
      )}
      {orders.data?.length === 0 && (
        <>
          <p className={form.lead}>{t('orders.none')}</p>
          <div>
            <Link to={paths.home} className={form.primary}>
              {t('cart.browse')}
            </Link>
          </div>
        </>
      )}
      {orders.data && orders.data.length > 0 && (
        <ul className={styles.list} aria-label={t('screen.orders')}>
          {orders.data.map((order) => (
            <li key={order.id}>
              <Link to={paths.order(order.id)} className={styles.row}>
                <span className={styles.what}>
                  <span className={styles.stall} translate="no">
                    {order.stall_name}
                  </span>
                  <span>{t('order.number', { number: order.number })}</span>
                  <span>{dayAndTime(order.placed_at, locale)}</span>
                </span>
                <span className={styles.total}>{formatSen(order.total_sen)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
