//! Cart pricing: subtotal + delivery fee + service fee = total (FR05, FR13).
//!
//! The total is always worked out here from the current menu, in whole sen
//! with no rounding step. The view shows it, and placing the order prices the
//! cart again and compares, so a price edit in between is never charged
//! silently.

use serde::{Deserialize, Serialize};

use crate::{
    cart::Cart,
    catalogue::open_state,
    menu::{Menu, chosen, validate_option_selection},
    money::Sen,
    settings::PlatformSettings,
    time::Timestamp,
};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PricedLine {
    pub line_id: String,
    pub item_id: String,
    pub name: String,
    pub option_names: Vec<String>,
    /// Base price plus the chosen price changes.
    pub unit_price_sen: Sen,
    pub quantity: u32,
    pub line_total_sen: Sen,
    /// False if the item sold out, left the menu, or its choices no longer fit.
    pub available: bool,
}

/// Why checkout is not possible yet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CheckoutBlocker {
    EmptyCart,
    StallClosed,
    ItemUnavailable,
    NotSignedIn,
    NoAddress,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CartPricing {
    pub lines: Vec<PricedLine>,
    /// Sum of the available lines.
    pub subtotal_sen: Sen,
    pub delivery_fee_sen: Sen,
    pub service_fee_sen: Sen,
    pub total_sen: Sen,
    pub can_checkout: bool,
    pub blockers: Vec<CheckoutBlocker>,
}

/// Prices the cart from the current menu (FR05).
///
/// `menu` is the menu of the cart's stall (`None` when the cart is empty or
/// the menu could not be loaded, in which case every line reads as
/// unavailable). Lines that sold out stay in the cart marked unavailable and
/// leave the subtotal. Fees apply only when something can be ordered.
#[must_use]
pub fn price_cart(
    cart: &Cart,
    menu: Option<&Menu>,
    settings: &PlatformSettings,
    signed_in: bool,
    has_address: bool,
    now: Timestamp,
) -> CartPricing {
    let menu = menu.filter(|m| cart.stall_id.as_deref() == Some(m.stall.summary.id.as_str()));
    let lines: Vec<PricedLine> = cart
        .lines
        .iter()
        .map(|line| match menu.and_then(|m| m.item(&line.item_id)) {
            Some(item) => {
                let picked = chosen(item, &line.option_ids);
                let unit = picked.iter().fold(item.price_sen, |acc, c| {
                    acc.saturating_add(c.price_delta_sen)
                });
                PricedLine {
                    line_id: line.line_id.clone(),
                    item_id: item.id.clone(),
                    name: item.name.clone(),
                    option_names: picked.iter().map(|c| c.name.clone()).collect(),
                    unit_price_sen: unit,
                    quantity: line.quantity,
                    line_total_sen: unit.saturating_mul(line.quantity),
                    available: item.available
                        && validate_option_selection(item, &line.option_ids).is_ok(),
                }
            }
            None => PricedLine {
                line_id: line.line_id.clone(),
                item_id: line.item_id.clone(),
                name: "No longer on the menu".to_owned(),
                option_names: Vec::new(),
                unit_price_sen: Sen::ZERO,
                quantity: line.quantity,
                line_total_sen: Sen::ZERO,
                available: false,
            },
        })
        .collect();

    let subtotal = lines
        .iter()
        .filter(|l| l.available)
        .fold(Sen::ZERO, |acc, l| acc.saturating_add(l.line_total_sen));
    let (delivery_fee, service_fee) = match menu {
        Some(m) if subtotal > Sen::ZERO => {
            (m.stall.summary.delivery_fee_sen, settings.service_fee_sen)
        }
        _ => (Sen::ZERO, Sen::ZERO),
    };
    let total = subtotal
        .saturating_add(delivery_fee)
        .saturating_add(service_fee);

    let mut blockers = Vec::new();
    if cart.lines.is_empty() {
        blockers.push(CheckoutBlocker::EmptyCart);
    } else {
        let open = menu.is_some_and(|m| open_state(&m.stall, now).is_open());
        if !open {
            blockers.push(CheckoutBlocker::StallClosed);
        }
        if lines.iter().any(|l| !l.available) {
            blockers.push(CheckoutBlocker::ItemUnavailable);
        }
    }
    if !signed_in {
        blockers.push(CheckoutBlocker::NotSignedIn);
    }
    if !has_address {
        blockers.push(CheckoutBlocker::NoAddress);
    }

    CartPricing {
        lines,
        subtotal_sen: subtotal,
        delivery_fee_sen: delivery_fee,
        service_fee_sen: service_fee,
        total_sen: total,
        can_checkout: blockers.is_empty(),
        blockers,
    }
}
