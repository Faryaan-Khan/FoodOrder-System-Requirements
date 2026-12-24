import { Navigate, type RouteObject } from 'react-router';
import { Layout } from './Layout';
import RouteError from '../screens/RouteError';
import { screens } from './screens';

/** Screens load on demand, so the first visit only downloads the shell. */
const lazy = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({
  Component: (await load()).default,
});

export const routes: RouteObject[] = [
  {
    path: '/',
    Component: Layout,
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: lazy(screens.home) },
      { path: 'stalls', element: <Navigate to="/" replace /> },
      { path: 'stalls/:stallId', lazy: lazy(screens.stall) },
      { path: 'stalls/:stallId/items/:itemId', lazy: lazy(screens.item) },
      { path: 'cart', lazy: lazy(screens.cart) },
      { path: 'checkout', lazy: lazy(screens.checkout) },
      { path: 'orders', lazy: lazy(screens.orders) },
      { path: 'orders/:orderId', lazy: lazy(screens.order) },
      { path: 'sign-in', lazy: lazy(screens.signIn) },
      { path: 'set-up', lazy: lazy(() => import('../features/setup/SetUp')) },
      { path: 'account', lazy: lazy(screens.account) },
      { path: 'account/addresses', lazy: lazy(() => import('../features/account/AddressBook')) },
      { path: 'account/delete', lazy: lazy(() => import('../features/account/DeleteAccount')) },
      { path: 'kitchen', lazy: lazy(() => import('../screens/Kitchen')) },
      { path: 'admin', lazy: lazy(() => import('../screens/Admin')) },
      { path: 'settings', lazy: lazy(screens.settings) },
      { path: 'engine', lazy: lazy(() => import('../screens/Skeleton')) },
      { path: '*', lazy: lazy(() => import('../screens/NotFound')) },
    ],
  },
];
