//! Order estimates (FR05, FR06) and anonymising (NFR05).

mod common;
use common::*;
use fos_core::order::{OrderStatus, anonymise_order, eta_minutes};

/// UT-CORE-06
#[test]
fn ut_core_06_eta_minutes_by_status() {
    let s = mak_cik_menu().stall;
    let set = settings();
    assert_eq!(eta_minutes(OrderStatus::Placed, &s, &set), 25);
    assert_eq!(eta_minutes(OrderStatus::Preparing, &s, &set), 25);
    assert_eq!(eta_minutes(OrderStatus::Ready, &s, &set), 15);
    assert_eq!(eta_minutes(OrderStatus::PickedUp, &s, &set), 12);
    assert_eq!(eta_minutes(OrderStatus::OnTheWay, &s, &set), 11);
    for done in [
        OrderStatus::Delivered,
        OrderStatus::Rejected,
        OrderStatus::Cancelled,
    ] {
        assert_eq!(eta_minutes(done, &s, &set), 0);
        assert!(done.is_final());
    }
}

/// NFR05 (no test case ID yet)
#[test]
fn nfr05_anonymised_order_keeps_items_and_amounts_only() {
    let order = placed_order();
    let anon = anonymise_order(&order);
    assert_eq!(anon.customer_name, "Deleted customer");
    assert!(
        anon.address.line1.is_empty()
            && anon.address.postcode.is_empty()
            && anon.address.line2.is_none()
    );
    assert_eq!(anon.lines, order.lines);
    assert_eq!(anon.total_sen, order.total_sen);
    assert_eq!(anon.placed_at, order.placed_at);
}
