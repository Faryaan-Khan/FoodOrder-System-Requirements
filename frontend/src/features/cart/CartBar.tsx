import { Link } from 'react-router';
import { paths } from '../../app/paths';
import { useT } from '../../i18n';
import { formatSen } from '../../lib/money';
import { useCart } from './CartProvider';
import styles from './CartBar.module.css';

/** The way to the cart on phones and tablets: it stays at the thumb while a menu scrolls (FR04). */
export function CartBar() {
  const { view, count } = useCart();
  const t = useT();
  if (!view || count === 0) return null;
  return (
    <div className={styles.bar}>
      <Link to={paths.cart} state={{ fromBar: true }} className={styles.link}>
        <span>{t('cart.see')}</span>{' '}
        <span>{t('cart.barCount', { count, total: formatSen(view.pricing.subtotal_sen) })}</span>
      </Link>
    </div>
  );
}
