// End-to-end check of the WebAssembly package from JavaScript.
//
// Build a Node copy first, then run this file:
//   wasm-pack build crates/fos-engine --target nodejs --out-dir pkg-node
//   node crates/fos-engine/tests/smoke.mjs crates/fos-engine/pkg-node
//
// It walks one order from cart to delivery through the exported functions and
// checks the result shapes the front end relies on.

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
const kitchen = { account_id: 'k-1', role: 'kitchen', stall_id: 'mak-cik' };
const provider = { account_id: null, role: 'delivery_provider', stall_id: null };

// Formatting and card checks.
assert.equal(engine.format_myr(1290), 'RM 12.90');
assert.equal(engine.luhn_valid('4242 4242 4242 4242'), true);
assert.equal(engine.card_expiry_valid(12, 26, NOW), true);

// Results never throw: errors come back as { ok: false, error }.
const missing = engine.validate_option_selection(nasiLemak, []);
assert.equal(missing.ok, false);
assert.equal(missing.error.code, 'option_rules_violated');
assert.deepEqual(engine.price_line(nasiLemak, ['pedas'], 2), { ok: true, value: 1700 });
const garbage = engine.cart_add({}, menu, {}, 'l1', NOW);
assert.equal(garbage.ok, false);
assert.equal(garbage.error.code, 'validation_failed');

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

// Cart and pricing.
let cart = engine.cart_clear(NOW);
const added = engine.cart_add(cart, menu, { item_id: 'nasi-lemak', option_ids: ['pedas'], quantity: 2 }, 'l1', NOW);
assert.equal(added.ok, true);
cart = added.value;
assert.equal(cart.lines[0].note, null); // null, not undefined
const pricing = engine.price_cart(cart, menu, settings, true, true, NOW);
assert.equal(pricing.total_sen, 1700 + 200 + 50);
assert.equal(pricing.can_checkout, true);
assert.deepEqual(engine.sanitize_cart('not a cart', NOW).lines, []);

// Place, move through the kitchen, then let the simulated provider deliver.
const placed = engine.place_order({
  cart, menu, settings, actor: customer,
  customer: { id: 'cust-1', role: 'customer', name: 'Aisyah', email: 'a@example.com', stall_id: null, created_at: NOW },
  address: { id: 'a1', label: 'Hostel', line1: 'Block C', line2: null, postcode: '06010', city: 'Alor Setar', is_default: true },
  payment: { method: 'cash_on_delivery' }, expected_total_sen: pricing.total_sen,
  ids: { order_id: 'o1', number: 'A001' }, now: NOW,
});
assert.equal(placed.ok, true, JSON.stringify(placed.error));
assert.equal(placed.value.event.type, 'order.placed');
let order = placed.value.order;
assert.deepEqual(engine.allowed_actions(order, kitchen, NOW), ['accept', 'reject']);

const stale = engine.transition(order, 'accept', kitchen, stall, settings, NOW, { expected_version: 0 });
assert.equal(stale.error.code, 'version_conflict');
assert.equal(stale.error.current.version, 1);

for (const action of ['accept', 'start_preparing', 'mark_ready']) {
  const moved = engine.transition(order, action, kitchen, stall, settings, NOW, { expected_version: order.version });
  assert.equal(moved.ok, true, JSON.stringify(moved.error));
  order = moved.value.order;
}
assert.equal(order.status, 'ready');
assert.equal(order.delivery_plan.delivered_at, '2026-12-20T04:15:00.000Z');

const later = '2026-12-20T05:00:00.000Z';
const due = engine.due_delivery_steps(order, later);
assert.deepEqual(due, ['pick_up', 'depart', 'deliver']);
for (const action of due) {
  order = engine.transition(order, action, provider, stall, settings, later).value.order;
}
assert.equal(order.status, 'delivered');

const rated = engine.rate(order, stall, 5, customer, later);
assert.equal(rated.ok, true, JSON.stringify(rated.error));
assert.equal(rated.value.stall.rating_avg_x100, 500);
assert.equal(engine.eta_minutes('ready', stall, settings), 15);

console.log('fos-engine smoke test passed');
