import type { Account, Address, Cart, MenuItem, MenuSection, PlatformSettings, Stall } from './contract';

/** What the engine host keeps in IndexedDB, beyond the contract types themselves. */

export type CredentialRecord = { account_id: string; hash: string };

export type SessionRecord = {
  token: string;
  account_id: string;
  created_at: string;
  expires_at: string;
};

export type AddressRecord = Address & { account_id: string; created_at: string };

/** `must_change_password` is set on accounts made with a temporary password (FR18 fit 5, FR20 fit 4). */
export type AccountRecord = Account & { email_key: string; must_change_password?: boolean };

/** Menu without the stall (stored separately), plus soft-deleted items for reorder. */
export type MenuRecord = {
  stall_id: string;
  sections: MenuSection[];
  archived: MenuItem[];
  updated_at: string;
};

export type StallRecord = Stall;

export type CartRecord = { device: 'this-device'; cart: unknown };

export type IdempotencyRecord = { key: string; account_id: string; order_id: string; at: string };

export type CounterRecord = { key: string; value: number };

export type SettingsRecord = { key: 'platform'; value: PlatformSettings } | { key: 'simulation_speed'; value: number };

export const DEVICE_CART_KEY = 'this-device';

export type { Cart };
