import { NavLink } from 'react-router';
import { paths } from '../../app/paths';
import { useT } from '../../i18n';
import { useCart } from './CartProvider';
import styles from './CartLink.module.css';

/** Cart in the top bar, with how many dishes are in it. The count pulses once when a dish goes in. */
export function CartLink({ activeClass }: { activeClass?: string }) {
  const { status, count, adds } = useCart();
  const t = useT();
  if (status === 'unavailable') return null;
  return (
    <li>
      <NavLink to={paths.cart} className={({ isActive }) => (isActive ? activeClass : undefined)}>
        {t('nav.cart')}
        {count > 0 && (
          <>
            <span key={adds} className={adds > 0 ? `${styles.count} ${styles.pulse}` : styles.count} aria-hidden="true">
              {count}
            </span>{' '}
            <span className="visually-hidden">{t('cart.count', { count })}</span>
          </>
        )}
      </NavLink>
    </li>
  );
}
