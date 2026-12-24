/** Every screen's download, so the router can load one on demand and the shell can fetch the likely ones early. */
export const screens = {
  home: () => import('../screens/Home'),
  stall: () => import('../screens/Stall'),
  item: () => import('../screens/Item'),
  cart: () => import('../screens/Cart'),
  checkout: () => import('../screens/Checkout'),
  orders: () => import('../screens/Orders'),
  order: () => import('../screens/Order'),
  signIn: () => import('../features/auth/SignIn'),
  account: () => import('../features/account/Account'),
  settings: () => import('../screens/Settings'),
};

/** Wait after the first page is up, so its own data and pictures come first (NFR01). */
const PRELOAD_AFTER_MS = 1500;

/**
 * Downloads the customer's screens once the first one has settled, so moving
 * between them never waits for the network. Skipped when the device asks to
 * save data. Returns a function that calls it off.
 */
export function preloadScreens(): () => void {
  const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saving) return () => {};
  const timer = setTimeout(() => {
    // One that fails here is fetched again when someone opens it.
    for (const load of Object.values(screens)) load().catch(() => {});
  }, PRELOAD_AFTER_MS);
  return () => clearTimeout(timer);
}
