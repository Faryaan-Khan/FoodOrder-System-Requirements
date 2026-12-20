//! Pricing and placing an order (UT-CORE-04, FR05, FR09).

mod common;
use common::*;
use fos_core::{
    ErrorCode, Sen,
    auth::ActorRole,
    cart::Cart,
    order::{EngineEvent, OrderStatus, PaymentChoice, PaymentMethod, PaymentStatus, place_order},
    pricing::{CheckoutBlocker, price_cart},
};

/// UT-CORE-04
#[test]
fn ut_core_04_total_is_subtotal_plus_delivery_plus_service_fee() {
    let cart = full_cart();
    let p = price_cart(
        &cart,
        Some(&mak_cik_menu()),
        &settings(),
        true,
        true,
        noon(),
    );
    // 2 x (8.50 + 1.50) + 2.80 = 22.80; + 2.00 delivery + 0.50 service.
    assert_eq!(p.lines[0].unit_price_sen, Sen::rm(10, 0));
    assert_eq!(p.lines[0].option_names, ["Pedas", "Telur mata"]);
    assert_eq!(p.subtotal_sen, Sen::rm(22, 80));
    assert_eq!(p.delivery_fee_sen, Sen::rm(2, 0));
    assert_eq!(p.service_fee_sen, Sen::rm(0, 50));
    assert_eq!(p.total_sen, Sen::rm(25, 30));
    assert!(p.can_checkout);
    assert_eq!(p.blockers, Vec::new());
}

/// UT-CORE-04
#[test]
fn ut_core_04_service_fee_comes_from_platform_settings() {
    let mut s = settings();
    s.service_fee_sen = Sen::rm(1, 20);
    let p = price_cart(&full_cart(), Some(&mak_cik_menu()), &s, true, true, noon());
    assert_eq!(p.total_sen, Sen::rm(26, 0));
}

/// UT-CORE-04
#[test]
fn ut_core_04_blockers_explain_why_checkout_is_off() {
    let empty = price_cart(
        &Cart::empty(noon()),
        None,
        &settings(),
        false,
        false,
        noon(),
    );
    assert_eq!(
        empty.blockers,
        [
            CheckoutBlocker::EmptyCart,
            CheckoutBlocker::NotSignedIn,
            CheckoutBlocker::NoAddress
        ]
    );
    assert_eq!(empty.total_sen, Sen::ZERO);

    let night = ts("2026-12-20T15:00:00Z");
    let closed = price_cart(
        &full_cart(),
        Some(&mak_cik_menu()),
        &settings(),
        true,
        true,
        night,
    );
    assert_eq!(closed.blockers, [CheckoutBlocker::StallClosed]);
}

/// UT-CORE-04
#[test]
fn ut_core_04_sold_out_lines_stay_but_leave_the_total() {
    let mut menu = mak_cik_menu();
    menu.sections[0].items[1].available = false; // teh tarik sells out
    let p = price_cart(&full_cart(), Some(&menu), &settings(), true, true, noon());
    assert!(!p.lines[1].available);
    assert_eq!(p.subtotal_sen, Sen::rm(20, 0));
    assert_eq!(p.blockers, [CheckoutBlocker::ItemUnavailable]);

    // An item removed from the menu, or a menu for another stall.
    menu.sections[0].items.remove(1);
    let p = price_cart(&full_cart(), Some(&menu), &settings(), true, true, noon());
    assert_eq!(p.lines[1].name, "No longer on the menu");
    let p = price_cart(
        &full_cart(),
        Some(&ah_seng_menu()),
        &settings(),
        true,
        true,
        noon(),
    );
    assert!(p.lines.iter().all(|l| !l.available));
    assert_eq!(p.total_sen, Sen::ZERO);
    assert!(p.blockers.contains(&CheckoutBlocker::StallClosed));
}

/// UT-CORE-04
#[test]
fn ut_core_04_choices_that_no_longer_fit_block_checkout() {
    let mut menu = mak_cik_menu();
    menu.sections[0].items[0].option_groups[1].max_select = 0; // owner breaks the add-on group
    let p = price_cart(&full_cart(), Some(&menu), &settings(), true, true, noon());
    assert!(!p.lines[0].available);
}

/// UT-CORE-04
#[test]
fn ut_core_04_placing_builds_the_order_snapshot() {
    let placed = place_order(&place_input(full_cart())).unwrap();
    let order = &placed.order;
    assert_eq!(order.status, OrderStatus::Placed);
    assert_eq!(order.version, 1);
    assert_eq!(order.number, "A001");
    assert_eq!(order.customer_name, "Aisyah");
    assert_eq!(order.stall_name, "Mak Cik Nasi Lemak");
    assert_eq!(order.total_sen, Sen::rm(25, 30));
    assert_eq!(order.lines[0].option_ids, ["egg", "pedas"]);
    assert_eq!(order.lines[0].option_names, ["Pedas", "Telur mata"]);
    assert_eq!(order.payment.status, PaymentStatus::DueOnDelivery);
    assert_eq!(order.address.postcode, "06010");
    // 10 min prep + 15 min travel.
    assert_eq!(order.estimated_delivery_at, noon().plus_minutes(25));
    assert_eq!(order.history.len(), 1);
    assert_eq!(order.history[0].from, None);
    assert_eq!(order.history[0].actor, ActorRole::Customer);
    assert!(matches!(&placed.event, EngineEvent::OrderPlaced { order: o } if **o == *order));
    let json = serde_json::to_value(&placed.event).unwrap();
    assert_eq!(json["type"], "order.placed");
}

/// UT-CORE-08
#[test]
fn ut_core_08_simulated_card_is_marked_paid() {
    let mut input = place_input(full_cart());
    input.payment = PaymentChoice {
        method: PaymentMethod::CardSimulated,
    };
    let order = place_order(&input).unwrap().order;
    assert_eq!(order.payment.status, PaymentStatus::PaidSimulated);
}

/// UT-CORE-04
#[test]
fn ut_core_04_price_change_is_caught_with_new_pricing() {
    let mut input = place_input(full_cart());
    input.expected_total_sen = Sen::rm(24, 0);
    let err = place_order(&input).unwrap_err();
    assert_eq!(err.code, ErrorCode::PriceChanged);
    assert_eq!(err.pricing.unwrap().total_sen, Sen::rm(25, 30));
}

/// UT-CORE-04
#[test]
fn ut_core_04_placing_is_refused_when_it_should_be() {
    let mut empty = place_input(full_cart());
    empty.cart = Cart::empty(noon());
    assert_eq!(
        place_order(&empty).unwrap_err().code,
        ErrorCode::ValidationFailed
    );

    let mut stranger = place_input(full_cart());
    stranger.actor = other_customer();
    assert_eq!(
        place_order(&stranger).unwrap_err().code,
        ErrorCode::Forbidden
    );

    let mut kitchen = place_input(full_cart());
    kitchen.actor = staff(ActorRole::Kitchen, "mak-cik");
    assert_eq!(
        place_order(&kitchen).unwrap_err().code,
        ErrorCode::Forbidden
    );

    let mut anon = place_input(full_cart());
    anon.actor = anonymous();
    assert_eq!(place_order(&anon).unwrap_err().code, ErrorCode::Forbidden);

    let mut closed = place_input(full_cart());
    closed.now = ts("2026-12-20T15:00:00Z");
    assert_eq!(
        place_order(&closed).unwrap_err().code,
        ErrorCode::StallClosed
    );

    let mut suspended = place_input(full_cart());
    suspended.menu.stall.suspended = true;
    assert_eq!(
        place_order(&suspended).unwrap_err().code,
        ErrorCode::ItemUnavailable
    );

    let mut sold_out = place_input(full_cart());
    sold_out.menu.sections[0].items[1].available = false;
    let err = place_order(&sold_out).unwrap_err();
    assert_eq!(err.code, ErrorCode::ItemUnavailable);
    assert_eq!(err.field_errors[0].field, "lines[1]");

    let mut wrong_menu = place_input(full_cart());
    wrong_menu.menu = ah_seng_menu();
    assert_eq!(
        place_order(&wrong_menu).unwrap_err().code,
        ErrorCode::ValidationFailed
    );

    let mut no_ids = place_input(full_cart());
    no_ids.ids.order_id = String::new();
    assert_eq!(place_order(&no_ids).unwrap_err().code, ErrorCode::Internal);
}
