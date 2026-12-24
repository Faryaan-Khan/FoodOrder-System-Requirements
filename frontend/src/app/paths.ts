/**
 * Every route in one place. The app is a hawker centre: many stalls, one
 * cart, delivery or pickup.
 */
export const paths = {
  home: '/',
  stall: (stallId: string) => `/stalls/${encodeURIComponent(stallId)}`,
  item: (stallId: string, itemId: string) =>
    `/stalls/${encodeURIComponent(stallId)}/items/${encodeURIComponent(itemId)}`,
  cart: '/cart',
  checkout: '/checkout',
  orders: '/orders',
  order: (orderId: string) => `/orders/${encodeURIComponent(orderId)}`,
  signIn: '/sign-in',
  register: '/sign-in?mode=register',
  setUp: '/set-up',
  account: '/account',
  addresses: '/account/addresses',
  deleteAccount: '/account/delete',
  kitchen: '/kitchen',
  admin: '/admin',
  settings: '/settings',
  engine: '/engine',
} as const;
