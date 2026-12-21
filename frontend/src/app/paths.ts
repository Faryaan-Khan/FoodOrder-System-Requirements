/**
 * Every route in one place. The app is a hawker centre: many stalls, one
 * cart, delivery or pickup.
 */
export const paths = {
  home: '/',
  stalls: '/stalls',
  stall: (stallId: string) => `/stalls/${encodeURIComponent(stallId)}`,
  item: (stallId: string, itemId: string) =>
    `/stalls/${encodeURIComponent(stallId)}/items/${encodeURIComponent(itemId)}`,
  cart: '/cart',
  checkout: '/checkout',
  orders: '/orders',
  order: (orderId: string) => `/orders/${encodeURIComponent(orderId)}`,
  signIn: '/sign-in',
  kitchen: '/kitchen',
  admin: '/admin',
  settings: '/settings',
} as const;
