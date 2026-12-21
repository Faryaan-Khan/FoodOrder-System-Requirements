import type { AddressInput, Role } from './contract';

/**
 * Sign-ins for the sample centre (CR-05). They exist only in a browser where
 * the visitor chose "Load sample centre" on SetupView, and the sign-in screen
 * lists them, so they are not secrets. They are hashed like any other password
 * (NFR04). A centre set up through "Set up your centre" has none of these.
 * Names and emails are made up.
 */
export interface SampleLogin {
  role: Role;
  name: string;
  email: string;
  password: string;
  stall_name: string | null;
}

export const SAMPLE_LOGINS: SampleLogin[] = [
  { role: 'admin', name: 'Mei Lin Tan', email: 'admin@example.com', password: 'sample-admin', stall_name: null },
  {
    role: 'customer',
    name: 'Nurul Aina',
    email: 'customer@example.com',
    password: 'sample-customer',
    stall_name: null,
  },
  {
    role: 'owner',
    name: 'Rosnah Ahmad',
    email: 'owner.nasilemak@example.com',
    password: 'sample-owner',
    stall_name: "Kak Nor's Nasi Lemak",
  },
  {
    role: 'kitchen',
    name: 'Hafiz Rahman',
    email: 'kitchen.nasilemak@example.com',
    password: 'sample-kitchen',
    stall_name: "Kak Nor's Nasi Lemak",
  },
  {
    role: 'owner',
    name: 'Kumar Pillai',
    email: 'owner.mamak@example.com',
    password: 'sample-owner',
    stall_name: 'Mamak Ali',
  },
  {
    role: 'kitchen',
    name: 'Daniel Wong',
    email: 'kitchen.mamak@example.com',
    password: 'sample-kitchen',
    stall_name: 'Mamak Ali',
  },
];

export const SAMPLE_CUSTOMER_ADDRESS: AddressInput = {
  label: 'Hostel',
  line1: 'Block C, Room 12',
  line2: null,
  postcode: '06010',
  city: 'Alor Setar',
  make_default: true,
};
