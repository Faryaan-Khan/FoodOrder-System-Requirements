// End-to-end check of the WebAssembly package from JavaScript.
//
// Build a Node copy first, then run this file:
//   wasm-pack build crates/fos-engine --target nodejs --out-dir pkg-node
//   node crates/fos-engine/tests/smoke.mjs crates/fos-engine/pkg-node
//
// It calls the exported functions and checks the result shapes the front end
// relies on.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const pkgDir = path.resolve(process.argv[2] ?? 'crates/fos-engine/pkg-node');
const engine = createRequire(import.meta.url)(path.join(pkgDir, 'fos_engine.js'));

const NOW = '2026-12-20T04:00:00.000Z'; // Sunday 12:00 in Kuala Lumpur
const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const settings = { service_fee_sen: 50, travel_minutes: 15, updated_at: NOW };
const stall = {
  id: 'mak-cik', name: 'Mak Cik Nasi Lemak', slug: 'mak-cik', cuisine: 'Malay', image_url: null,
  rating_avg_x100: null, rating_count: 0, rating_total: 0, delivery_fee_sen: 200, eta_minutes: 0,
  open_state: { kind: 'closed', opens_at: null }, dietary_tags: [],
  prep_minutes: 10, opening_hours: days.map((day) => ({ day, open: '07:00', close: '22:00' })),
  paused: false, suspended: false,
};
const nasiLemak = {
  id: 'nasi-lemak', stall_id: 'mak-cik', section_id: 'mains', name: 'Nasi lemak', description: null,
  price_sen: 850, image_url: null, tags: ['halal'], available: true, sort_order: 0,
  option_groups: [{ id: 'spice', name: 'Spice level', min_select: 1, max_select: 1,
    choices: [{ id: 'mild', name: 'Mild', price_delta_sen: 0 }, { id: 'pedas', name: 'Pedas', price_delta_sen: 0 }] }],
};
const menu = { stall, sections: [{ id: 'mains', stall_id: 'mak-cik', name: 'Mains', sort_order: 0, items: [nasiLemak] }], updated_at: NOW };
const customer = { account_id: 'cust-1', role: 'customer', stall_id: null };

// Formatting.
assert.equal(engine.format_myr(1290), 'RM 12.90');

// Results never throw: errors come back as { ok: false, error }.
const reg = engine.validate_registration({ name: 'Aisyah', email: 'aisyah@example.com', password: 'short' });
assert.equal(reg.ok, false);
assert.equal(reg.error.code, 'validation_failed');
assert.equal(reg.error.field_errors[0].field, 'password');
assert.deepEqual(engine.validate_address({ label: 'Hostel', line1: 'Block C', postcode: '06010', city: 'Alor Setar' }), { ok: true, value: null });
const garbage = engine.validate_address(42);
assert.equal(garbage.error.code, 'validation_failed');

// Permissions.
assert.equal(engine.authorize(customer, 'place_order', { stall_id: null, customer_id: null }).ok, true);
assert.equal(engine.authorize(customer, 'manage_menu', { stall_id: 'mak-cik', customer_id: null }).error.code, 'forbidden');

// Catalogue.
const card = engine.stall_summary(stall, [nasiLemak], settings, NOW);
assert.equal(card.open_state.kind, 'open');
assert.equal(card.eta_minutes, 25);
assert.equal(engine.search_catalogue([card], [menu], { text: 'NASI' }).length, 1);
assert.equal(engine.rank_stalls([card])[0].id, 'mak-cik');

console.log('fos-engine smoke test passed');
