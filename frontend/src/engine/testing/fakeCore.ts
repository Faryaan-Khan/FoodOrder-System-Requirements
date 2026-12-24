import type {
  ActorContext,
  Cart,
  CartLine,
  CartPricing,
  CoreAction,
  CoreResult,
  EngineError,
  FosCore,
  MenuItem,
  Order,
  OrderAction,
  OrderStatus,
  StallSummary,
  TransitionAction,
} from '../contract';

/**
 * Test double for the Rust core, used only by engine host tests until the
 * fos-engine WASM package builds. It follows engine-api.md closely enough to
 * exercise the host's I/O, sessions, events and races; it is not the source of
 * any business rule in the shipped app.
 */
const err = (code: EngineError['code'], message: string = code): CoreResult<never> => ({
  ok: false,
  error: { code, message },
});
const ok = <T>(value: T): CoreResult<T> => ({ ok: true, value });

const STAFF_ACTIONS: CoreAction[] = ['accept', 'reject', 'start_preparing', 'mark_ready'];
const MOVES: Record<TransitionAction, [OrderStatus[], OrderStatus]> = {
  accept: [['placed'], 'accepted'],
  reject: [['placed'], 'rejected'],
  start_preparing: [['accepted'], 'preparing'],
  mark_ready: [['preparing'], 'ready'],
  cancel: [['placed', 'accepted'], 'cancelled'],
  pick_up: [['ready'], 'picked_up'],
  depart: [['picked_up'], 'on_the_way'],
  deliver: [['on_the_way'], 'delivered'],
};

const addMinutes = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();

function allItems(menu: { sections: { items: MenuItem[] }[] }) {
  return menu.sections.flatMap((s) => s.items);
}

function priceOf(item: MenuItem, optionIds: string[]) {
  let unit = item.price_sen;
  const names: string[] = [];
  for (const g of item.option_groups)
    for (const c of g.choices)
      if (optionIds.includes(c.id)) {
        unit += c.price_delta_sen;
        names.push(c.name);
      }
  return { unit, names };
}

export function createFakeCore(): FosCore {
  const core: FosCore = {
    authorize(actor: ActorContext, action: CoreAction, resource) {
      const role = actor.role;
      const ownStall = actor.stall_id !== null && actor.stall_id === resource.stall_id;
      const allowed = (() => {
        switch (action) {
          case 'use_cart':
            return role === 'anonymous' || role === 'customer';
          case 'place_order':
          case 'manage_addresses':
          case 'delete_account':
          case 'rate':
            return role === 'customer';
          case 'cancel':
            return role === 'customer' && actor.account_id === resource.customer_id;
          case 'view_order':
            return (
              role === 'admin' ||
              (role === 'customer' && actor.account_id === resource.customer_id) ||
              ((role === 'kitchen' || role === 'owner') && ownStall)
            );
          case 'manage_menu':
          case 'manage_stall_settings':
          case 'manage_staff':
            return role === 'owner' && ownStall;
          case 'administer_stalls':
          case 'manage_platform_settings':
            return role === 'admin';
          default:
            return STAFF_ACTIONS.includes(action) && (role === 'kitchen' || role === 'owner') && ownStall;
        }
      })();
      return allowed ? ok(null) : err('forbidden');
    },
    allowed_actions: () => [] as OrderAction[],

    // First run (FR21), mirroring fos-core's auth.rs.
    validate_centre_setup(input, hasAdmin) {
      return hasAdmin ? err('forbidden', 'This centre has already been set up.') : core.validate_registration(input);
    },
    can_load_sample: (hasAdmin, hasStalls) =>
      hasAdmin || hasStalls
        ? err('forbidden', 'The sample centre can only be loaded into an empty browser.')
        : ok(null),
    can_remove_sample: (actor, sampleLoaded) => {
      if (actor.role !== 'admin') return err('forbidden', 'Only the administrator can do that.');
      return sampleLoaded ? ok(null) : err('forbidden', 'There is no sample centre to remove.');
    },
    validate_password_change: (newPassword, sameAsCurrent) => {
      const field_errors =
        [...newPassword].length < 8
          ? [{ field: 'new_password', message: 'must be at least 8 characters' }]
          : sameAsCurrent
            ? [{ field: 'new_password', message: 'must be different from your current password' }]
            : [];
      return field_errors.length
        ? { ok: false, error: { code: 'validation_failed', message: 'Choose a different password.', field_errors } }
        : ok(null);
    },
    validate_registration: (input) => {
      const field_errors = [
        ...(input.name.trim().length >= 1 && input.name.length <= 80
          ? []
          : [{ field: 'name', message: '1 to 80 characters' }]),
        ...(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email) ? [] : [{ field: 'email', message: 'Invalid email' }]),
        ...(input.password.length >= 8 ? [] : [{ field: 'password', message: 'At least 8 characters' }]),
      ];
      return field_errors.length
        ? { ok: false, error: { code: 'validation_failed', message: 'Check the form', field_errors } }
        : ok(null);
    },
    // Mirrors fos-core auth.rs validate_address: required label, line1 and city; 5-digit postcode.
    validate_address: (input) => {
      const filled = (value: string | null | undefined, max: number) =>
        Boolean(value?.trim()) && [...value!.trim()].length <= max;
      const field_errors = [
        ...(filled(input.label, 40) ? [] : [{ field: 'label', message: 'is required (at most 40 characters)' }]),
        ...(filled(input.line1, 120) ? [] : [{ field: 'line1', message: 'is required (at most 120 characters)' }]),
        ...([...(input.line2?.trim() ?? '')].length > 120
          ? [{ field: 'line2', message: 'must be at most 120 characters' }]
          : []),
        ...(/^\d{5}$/.test(input.postcode.trim()) ? [] : [{ field: 'postcode', message: 'must be exactly 5 digits' }]),
        ...(filled(input.city, 60) ? [] : [{ field: 'city', message: 'is required (at most 60 characters)' }]),
      ];
      return field_errors.length
        ? { ok: false, error: { code: 'validation_failed', message: 'Check the address.', field_errors } }
        : ok(null);
    },
    next_default_address: (remaining, createdOrder) =>
      createdOrder.filter((id) => remaining.some((a) => a.id === id)).at(-1) ?? null,
    anonymise_order: (order) => ({
      ...order,
      customer_name: 'Deleted customer',
      address: { label: '', line1: '', line2: null, postcode: '', city: '' },
    }),

    // Mirrors fos-core catalogue.rs open_state: weekly windows in Malaysian time.
    open_state(stall, now) {
      if (stall.suspended) return { kind: 'closed', opens_at: null };
      if (stall.paused) return { kind: 'paused' };
      const WEEK = 7 * 1440;
      const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
      const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
      const ms = Date.parse(now);
      const myt = new Date(ms + 8 * 3600_000);
      const position = ((myt.getUTCDay() + 6) % 7) * 1440 + myt.getUTCHours() * 60 + myt.getUTCMinutes();
      const startOfMinute = Math.floor(ms / 60_000) * 60_000;
      const at = (weekMinute: number) => new Date(startOfMinute + (weekMinute - position) * 60_000).toISOString();
      const windows = stall.opening_hours.flatMap((p) => {
        const start = days.indexOf(p.day) * 1440 + minutes(p.open);
        let end = days.indexOf(p.day) * 1440 + minutes(p.close);
        if (end <= start) end += 1440;
        return [-WEEK, 0, WEEK].map((shift) => [start + shift, end + shift] as const);
      });
      const current = windows.filter(([a, b]) => a <= position && position < b);
      if (current.length) return { kind: 'open', closes_at: at(Math.max(...current.map(([, b]) => b))) };
      const next = windows.map(([a]) => a).filter((a) => a > position);
      return { kind: 'closed', opens_at: next.length ? at(Math.min(...next)) : null };
    },
    stall_summary(stall, items, settings, now): StallSummary {
      return {
        id: stall.id,
        name: stall.name,
        slug: stall.slug,
        cuisine: stall.cuisine,
        image_url: stall.image_url,
        rating_avg_x100: stall.rating_count ? Math.round((stall.rating_total * 100) / stall.rating_count) : null,
        rating_count: stall.rating_count,
        rating_total: stall.rating_total,
        delivery_fee_sen: stall.delivery_fee_sen,
        eta_minutes: stall.prep_minutes + settings.travel_minutes,
        open_state: core.open_state(stall, now),
        dietary_tags: [...new Set(items.filter((i) => i.available).flatMap((i) => i.tags))],
      };
    },
    rank_stalls: (list) =>
      [...list].sort((a, b) => (b.rating_avg_x100 ?? 0) - (a.rating_avg_x100 ?? 0) || a.name.localeCompare(b.name)),
    // Mirrors fos-core catalogue.rs: cuisine and diet filters, then every word
    // in one field (stall name, cuisine, or one available dish), accent-insensitive.
    search_catalogue: (list, menus, query) => {
      const fold = (t: string) =>
        t
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      const words = fold(query.text ?? '')
        .split(/\s+/)
        .filter(Boolean);
      const cuisines = (query.cuisines ?? []).map((c) => fold(c.trim()));
      const dietary = query.dietary ?? [];
      const holdsEveryWord = (field: string) => words.every((w) => fold(field).includes(w));
      return list.filter((s) => {
        if (cuisines.length && !cuisines.includes(fold(s.cuisine.trim()))) return false;
        if (!dietary.every((t) => s.dietary_tags.includes(t))) return false;
        if (words.length === 0) return true;
        const menu = menus.find((m) => m.stall.id === s.id);
        return (
          holdsEveryWord(s.name) ||
          holdsEveryWord(s.cuisine) ||
          (!!menu &&
            allItems(menu)
              .filter((i) => i.available)
              .some((i) => holdsEveryWord(i.name)))
        );
      });
    },

    validate_option_selection(item, optionIds) {
      for (const g of item.option_groups) {
        const n = g.choices.filter((c) => optionIds.includes(c.id)).length;
        if (n < g.min_select || n > g.max_select) return err('option_rules_violated', g.name);
      }
      return ok(null);
    },
    price_line: (item, optionIds, quantity) => ok(priceOf(item, optionIds).unit * quantity),

    cart_add(cart, menu, input, newLineId, now) {
      const item = allItems(menu).find((i) => i.id === input.item_id);
      if (!item || !item.available) return err('item_unavailable');
      if (menu.stall.open_state.kind !== 'open') return err('stall_closed');
      const check = core.validate_option_selection(item, input.option_ids);
      if (!check.ok) return check;
      if (input.quantity < 1 || input.quantity > 20) return err('quantity_out_of_range');
      let base: Cart = cart;
      if (cart.stall_id && cart.stall_id !== menu.stall.id && cart.lines.length) {
        if (!input.replace_other_stall) return err('cart_other_stall');
        base = { stall_id: null, lines: [], updated_at: now };
      }
      const options = [...input.option_ids].sort();
      const same = base.lines.find((l) => l.item_id === item.id && l.option_ids.join() === options.join());
      if (same && same.quantity + input.quantity > 20) return err('quantity_out_of_range');
      const lines: CartLine[] = same
        ? base.lines.map((l) => (l === same ? { ...l, quantity: l.quantity + input.quantity } : l))
        : [
            ...base.lines,
            {
              line_id: newLineId,
              item_id: item.id,
              option_ids: options,
              quantity: input.quantity,
              note: input.note ?? null,
            },
          ];
      return ok({ stall_id: menu.stall.id, lines, updated_at: now });
    },
    cart_set_quantity(cart, lineId, quantity, now) {
      if (!cart.lines.some((l) => l.line_id === lineId)) return err('not_found');
      if (quantity < 0 || quantity > 20) return err('quantity_out_of_range');
      const lines =
        quantity === 0
          ? cart.lines.filter((l) => l.line_id !== lineId)
          : cart.lines.map((l) => (l.line_id === lineId ? { ...l, quantity } : l));
      return ok({ stall_id: lines.length ? cart.stall_id : null, lines, updated_at: now });
    },
    cart_set_note: (cart, lineId, note, now) =>
      ok({ ...cart, lines: cart.lines.map((l) => (l.line_id === lineId ? { ...l, note } : l)), updated_at: now }),
    cart_remove: (cart, lineId, now) => core.cart_set_quantity(cart, lineId, 0, now),
    cart_clear: (now) => ({ stall_id: null, lines: [], updated_at: now }),
    sanitize_cart(raw, now) {
      const cart = raw as Cart | null;
      return cart && Array.isArray(cart.lines) ? cart : core.cart_clear(now);
    },
    price_cart(cart, menu, settings, signedIn, hasAddress): CartPricing {
      const items = menu ? allItems(menu) : [];
      const lines = cart.lines.map((l) => {
        const item = items.find((i) => i.id === l.item_id);
        const { unit, names } = item ? priceOf(item, l.option_ids) : { unit: 0, names: [] };
        return {
          line_id: l.line_id,
          item_id: l.item_id,
          name: item?.name ?? 'Removed dish',
          option_names: names,
          unit_price_sen: unit,
          quantity: l.quantity,
          line_total_sen: unit * l.quantity,
          available: !!item?.available,
        };
      });
      const subtotal = lines.reduce((s, l) => s + l.line_total_sen, 0);
      const empty = lines.length === 0;
      const delivery = empty || !menu ? 0 : menu.stall.delivery_fee_sen;
      const service = empty ? 0 : settings.service_fee_sen;
      const blockers: CartPricing['blockers'] = [
        ...(empty ? (['empty_cart'] as const) : []),
        ...(lines.some((l) => !l.available) ? (['item_unavailable'] as const) : []),
        ...(menu && menu.stall.open_state.kind !== 'open' ? (['stall_closed'] as const) : []),
        ...(!signedIn ? (['not_signed_in'] as const) : []),
        ...(signedIn && !hasAddress ? (['no_address'] as const) : []),
      ];
      return {
        lines,
        subtotal_sen: subtotal,
        delivery_fee_sen: delivery,
        service_fee_sen: service,
        total_sen: subtotal + delivery + service,
        can_checkout: blockers.length === 0,
        blockers,
      };
    },

    place_order(input) {
      const pricing = core.price_cart(input.cart, input.menu, input.settings, true, true, input.now);
      if (!pricing.can_checkout)
        return err(pricing.blockers.includes('item_unavailable') ? 'item_unavailable' : 'stall_closed');
      if (pricing.total_sen !== input.expected_total_sen) {
        return { ok: false, error: { code: 'price_changed', message: 'Prices changed', pricing } };
      }
      const stall = input.menu.stall;
      const order: Order = {
        id: input.ids.order_id,
        number: input.ids.number,
        customer_id: input.customer.id,
        customer_name: input.customer.name,
        stall_id: stall.id,
        stall_name: stall.name,
        status: 'placed',
        version: 1,
        lines: pricing.lines.map((l, i) => ({
          item_id: l.item_id,
          option_ids: input.cart.lines[i]!.option_ids,
          name: l.name,
          option_names: l.option_names,
          unit_price_sen: l.unit_price_sen,
          quantity: l.quantity,
          line_total_sen: l.line_total_sen,
          note: input.cart.lines[i]!.note,
        })),
        subtotal_sen: pricing.subtotal_sen,
        delivery_fee_sen: pricing.delivery_fee_sen,
        service_fee_sen: pricing.service_fee_sen,
        total_sen: pricing.total_sen,
        payment: {
          method: input.payment.method,
          status: input.payment.method === 'card_simulated' ? 'paid_simulated' : 'due_on_delivery',
        },
        address: {
          label: input.address.label,
          line1: input.address.line1,
          line2: input.address.line2,
          postcode: input.address.postcode,
          city: input.address.city,
        },
        placed_at: input.now,
        estimated_delivery_at: addMinutes(input.now, stall.prep_minutes + 3 + input.settings.travel_minutes),
        delivery_plan: null,
        history: [{ from: null, to: 'placed', actor: 'customer', at: input.now, reason: null }],
        rating: null,
      };
      return ok({ order, event: { type: 'order.placed', order } });
    },

    transition(order, action, actor, stall, settings, now, options = {}) {
      if (actor.role !== 'delivery_provider' && actor.role !== 'system') {
        const auth = core.authorize(actor as ActorContext, action, {
          stall_id: order.stall_id,
          customer_id: order.customer_id,
        });
        if (!auth.ok) return auth;
      } else if (!['pick_up', 'depart', 'deliver'].includes(action)) {
        return err('forbidden');
      }
      if (options.expected_version !== undefined && options.expected_version !== order.version) {
        return { ok: false, error: { code: 'version_conflict', message: 'stale', current: order } };
      }
      const [from, to] = MOVES[action];
      if (!from.includes(order.status)) return err('invalid_transition');
      if (action === 'reject' && !options.reason) return err('validation_failed', 'reason required');
      const speed = options.speed ?? 1;
      const next: Order = {
        ...order,
        status: to,
        version: order.version + 1,
        history: [
          ...order.history,
          {
            from: order.status,
            to,
            actor: actor.role === 'anonymous' ? 'system' : actor.role,
            at: now,
            reason: options.reason ?? null,
          },
        ],
        estimated_delivery_at: addMinutes(
          now,
          core.eta_minutes(to, stall, settings) / (action === 'mark_ready' ? speed : 1),
        ),
        delivery_plan:
          action === 'mark_ready'
            ? {
                picked_up_at: addMinutes(now, 3 / speed),
                on_the_way_at: addMinutes(now, 4 / speed),
                delivered_at: addMinutes(now, (4 + settings.travel_minutes) / speed),
              }
            : order.delivery_plan,
      };
      return ok({ order: next, event: { type: 'order.status_changed', order: next, from: order.status, to } });
    },
    due_delivery_steps(order, now) {
      const plan = order.delivery_plan;
      if (!plan) return [];
      const steps: [OrderStatus, TransitionAction, string][] = [
        ['ready', 'pick_up', plan.picked_up_at],
        ['picked_up', 'depart', plan.on_the_way_at],
        ['on_the_way', 'deliver', plan.delivered_at],
      ];
      const start = steps.findIndex(([status]) => status === order.status);
      if (start < 0) return [];
      return steps
        .slice(start)
        .filter(([, , at]) => at <= now)
        .map(([, action]) => action);
    },
    eta_minutes(status, stall, settings) {
      if (['placed', 'accepted', 'preparing'].includes(status)) return stall.prep_minutes + 3 + settings.travel_minutes;
      if (status === 'ready') return 3 + settings.travel_minutes;
      if (status === 'picked_up' || status === 'on_the_way') return settings.travel_minutes;
      return 0;
    },
    rate(order, stall, stars, actor, now) {
      if (actor.role !== 'customer' || actor.account_id !== order.customer_id) return err('forbidden');
      if (order.status !== 'delivered') return err('invalid_transition');
      if (order.rating !== null) return err('already_rated');
      if (stars < 1 || stars > 5 || !Number.isInteger(stars)) return err('validation_failed');
      const next = { ...order, rating: stars, version: order.version + 1 };
      void now;
      return ok({
        order: next,
        stall: { ...stall, rating_count: stall.rating_count + 1, rating_total: stall.rating_total + stars },
        event: { type: 'order.rated', order: next },
      });
    },
    reorder(order, menu, cart, ids, now) {
      let current = cart;
      const skipped: { item_id: string; name: string; reason: 'unavailable' | 'removed' | 'stall_closed' }[] = [];
      let added = 0;
      order.lines.forEach((line, i) => {
        const item = allItems(menu).find((it) => it.id === line.item_id);
        if (!item) return skipped.push({ item_id: line.item_id, name: line.name, reason: 'removed' });
        const result = core.cart_add(
          current,
          menu,
          { item_id: item.id, option_ids: line.option_ids, quantity: line.quantity, replace_other_stall: true },
          ids[i]!,
          now,
        );
        if (result.ok) {
          current = result.value;
          added += 1;
        } else skipped.push({ item_id: item.id, name: line.name, reason: 'unavailable' });
      });
      return { added_lines: added, skipped, cart: current };
    },

    validate_menu_item: (input) =>
      input.price_sen >= 0 && input.price_sen <= 99_999 && input.name.trim() ? ok(null) : err('validation_failed'),
    ids_needed_for_item: (input) =>
      1 + (input.option_groups?.length ?? 0) + (input.option_groups ?? []).reduce((n, g) => n + g.choices.length, 0),
    build_menu_item(input, stallId, pool, existing) {
      let next = 0;
      const id = () => pool[next++]!;
      return ok({
        id: existing?.id ?? id(),
        stall_id: stallId,
        section_id: input.section_id,
        name: input.name,
        description: input.description ?? null,
        price_sen: input.price_sen,
        image_url: input.image_url ?? null,
        tags: input.tags ?? [],
        available: existing?.available ?? true,
        option_groups: (input.option_groups ?? []).map((g) => ({
          id: id(),
          name: g.name,
          min_select: g.min_select,
          max_select: g.max_select,
          choices: g.choices.map((c) => ({ id: id(), name: c.name, price_delta_sen: c.price_delta_sen })),
        })),
        sort_order: input.sort_order ?? 0,
      });
    },
    validate_stall_settings: (input) =>
      input.prep_minutes === undefined || (input.prep_minutes >= 1 && input.prep_minutes <= 120)
        ? ok(null)
        : err('validation_failed'),
    validate_platform_settings: (input) =>
      (input.service_fee_sen === undefined || (input.service_fee_sen >= 0 && input.service_fee_sen <= 1000)) &&
      (input.travel_minutes === undefined || (input.travel_minutes >= 1 && input.travel_minutes <= 120))
        ? ok(null)
        : err('validation_failed'),

    luhn_valid: (number) => {
      const digits = number.replace(/[ -]/g, '');
      if (!/^\d{12,19}$/.test(digits)) return false;
      const sum = [...digits].reverse().reduce((total, d, i) => {
        const n = Number(d) * (i % 2 ? 2 : 1);
        return total + (n > 9 ? n - 9 : n);
      }, 0);
      return sum % 10 === 0;
    },
    card_expiry_valid: (month, year, now) => {
      if (month < 1 || month > 12) return false;
      const full = year < 100 ? 2000 + year : year;
      const today = new Date(Date.parse(now) + 8 * 3_600_000); // Malaysian calendar
      return full * 12 + month >= today.getUTCFullYear() * 12 + today.getUTCMonth() + 1;
    },
    format_myr: (sen) => `RM ${(sen / 100).toFixed(2)}`,
  };
  return core;
}
