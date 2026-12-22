import { Navigate, type RouteObject } from 'react-router';
import { Layout } from './Layout';
import RouteError from '../screens/RouteError';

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
      { index: true, lazy: lazy(() => import('../screens/Home')) },
      { path: 'stalls', element: <Navigate to="/" replace /> },
      { path: 'stalls/:stallId', lazy: lazy(() => import('../screens/Stall')) },
      { path: 'stalls/:stallId/items/:itemId', lazy: lazy(() => import('../screens/Item')) },
      { path: 'cart', lazy: lazy(() => import('../screens/Cart')) },
      { path: 'checkout', lazy: lazy(() => import('../screens/Checkout')) },
      { path: 'orders', lazy: lazy(() => import('../screens/Orders')) },
      { path: 'orders/:orderId', lazy: lazy(() => import('../screens/Order')) },
      { path: 'sign-in', lazy: lazy(() => import('../features/auth/SignIn')) },
      { path: 'set-up', lazy: lazy(() => import('../features/setup/SetUp')) },
      { path: 'account', lazy: lazy(() => import('../features/account/Account')) },
      { path: 'account/addresses', lazy: lazy(() => import('../features/account/AddressBook')) },
      { path: 'account/delete', lazy: lazy(() => import('../features/account/DeleteAccount')) },
      { path: 'kitchen', lazy: lazy(() => import('../screens/Kitchen')) },
      { path: 'admin', lazy: lazy(() => import('../screens/Admin')) },
      { path: 'settings', lazy: lazy(() => import('../screens/Settings')) },
      { path: 'engine', lazy: lazy(() => import('../screens/Skeleton')) },
      { path: '*', lazy: lazy(() => import('../screens/NotFound')) },
    ],
  },
];
