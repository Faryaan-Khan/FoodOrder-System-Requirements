//! Order moves (UT-CORE-05, FR06, FR12, FR15), delivery simulation
//! (UT-CORE-06, FR06), kitchen rejection (UT-CORE-11, FR14), permissions
//! (UT-AUTH-03, NFR12), rating (UT-CORE-13, FR19), reorder (FR10) and
//! anonymising (NFR05).

mod common;
use common::*;
use fos_core::{
    ErrorCode, Timestamp,
    auth::{Actor, ActorRole, CoreAction, Resource, authorize},
    cart::Cart,
    catalogue::Stall,
    order::{
        EngineEvent, Order, OrderAction, OrderStatus, RejectionReason, SkipReason,
        TransitionAction as T, TransitionOptions, allowed_actions, anonymise_order,
        due_delivery_steps, eta_minutes, rate, reorder, transition,
    },
};

fn mak_cik() -> Stall {
    mak_cik_menu().stall
}

fn kitchen() -> Actor {
    staff(ActorRole::Kitchen, "mak-cik")
}

fn step(order: &Order, action: T, actor: &Actor, at: Timestamp) -> Order {
    transition(
        order,
        action,
        actor,
        &mak_cik(),
        &settings(),
        at,
        &TransitionOptions::default(),
    )
    .unwrap()
    .order
}

fn with_version(order: &Order) -> TransitionOptions {
    TransitionOptions {
        expected_version: Some(order.version),
        ..TransitionOptions::default()
    }
}

fn delivered_order() -> Order {
    let k = kitchen();
    let o = step(&placed_order(), T::Accept, &k, noon());
    let o = step(&o, T::StartPreparing, &k, noon());
    let o = step(&o, T::MarkReady, &k, noon());
    let o = step(&o, T::PickUp, &provider(), noon().plus_minutes(3));
    let o = step(&o, T::Depart, &provider(), noon().plus_minutes(5));
    step(&o, T::Deliver, &provider(), noon().plus_minutes(15))
}

#[test]
fn ut_core_05_happy_path_moves_forward_with_history_and_versions() {
    let o = delivered_order();
    assert_eq!(o.status, OrderStatus::Delivered);
    assert_eq!(o.version, 7);
    let path: Vec<_> = o.history.iter().map(|e| e.to).collect();
    assert_eq!(
        path,
        [
            OrderStatus::Placed,
            OrderStatus::Accepted,
            OrderStatus::Preparing,
            OrderStatus::Ready,
            OrderStatus::PickedUp,
            OrderStatus::OnTheWay,
            OrderStatus::Delivered
        ]
    );
    assert_eq!(o.history[4].actor, ActorRole::DeliveryProvider);
    assert_eq!(o.estimated_delivery_at, noon().plus_minutes(15));
    assert_eq!(o.delivered_at(), Some(noon().plus_minutes(15)));
}

#[test]
fn ut_core_05_skipping_or_going_back_is_rejected() {
    let placed = placed_order();
    let k = kitchen();
    let err = transition(
        &placed,
        T::MarkReady,
        &k,
        &mak_cik(),
        &settings(),
        noon(),
        &with_version(&placed),
    )
    .unwrap_err();
    assert_eq!(err.code, ErrorCode::InvalidTransition);
    assert_eq!(err.current.unwrap().version, 1);
    let delivered = delivered_order();
    for action in [T::Accept, T::Cancel, T::Deliver] {
        let actor = match action {
            T::Cancel => customer(),
            T::Deliver => provider(),
            _ => k.clone(),
        };
        let err = transition(
            &delivered,
            action,
            &actor,
            &mak_cik(),
            &settings(),
            noon(),
            &TransitionOptions::default(),
        )
        .unwrap_err();
        assert_eq!(err.code, ErrorCode::InvalidTransition, "{action:?}");
    }
}

#[test]
fn ut_core_05_customer_cancels_only_before_preparing() {
    let placed = placed_order();
    let cancelled = step(&placed, T::Cancel, &customer(), noon());
    assert_eq!(cancelled.status, OrderStatus::Cancelled);
    assert_eq!(
        cancelled.estimated_delivery_at,
        placed.estimated_delivery_at
    );

    let accepted = step(&placed, T::Accept, &kitchen(), noon());
    assert_eq!(
        step(&accepted, T::Cancel, &customer(), noon()).status,
        OrderStatus::Cancelled
    );

    let preparing = step(&accepted, T::StartPreparing, &kitchen(), noon());
    let err = transition(
        &preparing,
        T::Cancel,
        &customer(),
        &mak_cik(),
        &settings(),
        noon(),
        &TransitionOptions::default(),
    )
    .unwrap_err();
    assert_eq!(err.code, ErrorCode::InvalidTransition);
    assert!(err.message.contains("can no longer be cancelled"));
}

#[test]
fn ut_core_05_stale_version_conflicts_and_returns_the_current_order() {
    let placed = placed_order();
    let accepted = step(&placed, T::Accept, &kitchen(), noon());
    let err = transition(
        &accepted,
        T::StartPreparing,
        &kitchen(),
        &mak_cik(),
        &settings(),
        noon(),
        &with_version(&placed),
    )
    .unwrap_err();
    assert_eq!(err.code, ErrorCode::VersionConflict);
    assert_eq!(err.current.unwrap().status, OrderStatus::Accepted);
}

#[test]
fn ut_core_05_events_and_estimates_follow_each_move() {
    let placed = placed_order();
    let moved = transition(
        &placed,
        T::Accept,
        &kitchen(),
        &mak_cik(),
        &settings(),
        noon().plus_minutes(2),
        &with_version(&placed),
    )
    .unwrap();
    assert!(matches!(
        moved.event,
        EngineEvent::OrderStatusChanged {
            from: OrderStatus::Placed,
            to: OrderStatus::Accepted,
            ..
        }
    ));
    assert_eq!(moved.order.estimated_delivery_at, noon().plus_minutes(27));
    let json = serde_json::to_value(&moved.event).unwrap();
    assert_eq!(json["type"], "order.status_changed");
    assert_eq!(json["from"], "placed");
}

#[test]
fn ut_core_06_ready_writes_the_delivery_plan_and_steps_come_due_in_order() {
    let k = kitchen();
    let o = step(
        &step(&placed_order(), T::Accept, &k, noon()),
        T::StartPreparing,
        &k,
        noon(),
    );
    let ready = step(&o, T::MarkReady, &k, noon());
    let plan = ready.delivery_plan.unwrap();
    // 15 minutes travel: pick up at 20%, depart at 30%, deliver at 100%.
    assert_eq!(plan.picked_up_at, noon().plus_minutes(3));
    assert_eq!(
        plan.on_the_way_at,
        Timestamp::from_millis(noon().millis() + 270_000)
    );
    assert_eq!(plan.delivered_at, noon().plus_minutes(15));
    assert_eq!(ready.estimated_delivery_at, plan.delivered_at);

    assert!(due_delivery_steps(&ready, noon().plus_minutes(2)).is_empty());
    assert_eq!(
        due_delivery_steps(&ready, noon().plus_minutes(3)),
        [T::PickUp]
    );
    assert_eq!(
        due_delivery_steps(&ready, noon().plus_minutes(5)),
        [T::PickUp, T::Depart]
    );
    // Caught up in order after every tab was closed.
    assert_eq!(
        due_delivery_steps(&ready, noon().plus_minutes(60)),
        [T::PickUp, T::Depart, T::Deliver]
    );
    let picked = step(&ready, T::PickUp, &provider(), noon().plus_minutes(3));
    assert_eq!(
        due_delivery_steps(&picked, noon().plus_minutes(60)),
        [T::Depart, T::Deliver]
    );
    assert!(due_delivery_steps(&placed_order(), noon().plus_minutes(60)).is_empty());
    assert!(due_delivery_steps(&delivered_order(), noon().plus_minutes(60)).is_empty());
}

#[test]
fn ut_core_06_demo_speed_shortens_plan_and_estimate_together() {
    let k = kitchen();
    let o = step(
        &step(&placed_order(), T::Accept, &k, noon()),
        T::StartPreparing,
        &k,
        noon(),
    );
    let fast = TransitionOptions {
        speed: Some(10.0),
        ..TransitionOptions::default()
    };
    let ready = transition(&o, T::MarkReady, &k, &mak_cik(), &settings(), noon(), &fast)
        .unwrap()
        .order;
    let plan = ready.delivery_plan.unwrap();
    assert_eq!(
        plan.delivered_at,
        Timestamp::from_millis(noon().millis() + 90_000)
    );
    assert_eq!(ready.estimated_delivery_at, plan.delivered_at);
    // Nonsense speeds fall back to real time.
    for speed in [0.0, -2.0, f64::NAN, f64::INFINITY] {
        let opts = TransitionOptions {
            speed: Some(speed),
            ..TransitionOptions::default()
        };
        let r = transition(&o, T::MarkReady, &k, &mak_cik(), &settings(), noon(), &opts)
            .unwrap()
            .order;
        assert_eq!(
            r.delivery_plan.unwrap().delivered_at,
            noon().plus_minutes(15)
        );
    }
}

#[test]
fn ut_core_06_eta_minutes_by_status() {
    let s = mak_cik();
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

#[test]
fn ut_core_11_reject_needs_a_reason_from_the_fixed_list() {
    let placed = placed_order();
    let err = transition(
        &placed,
        T::Reject,
        &kitchen(),
        &mak_cik(),
        &settings(),
        noon(),
        &TransitionOptions::default(),
    )
    .unwrap_err();
    assert_eq!(err.code, ErrorCode::ValidationFailed);
    let with_reason = TransitionOptions {
        reason: Some(RejectionReason::TooBusy),
        ..TransitionOptions::default()
    };
    let rejected = transition(
        &placed,
        T::Reject,
        &kitchen(),
        &mak_cik(),
        &settings(),
        noon(),
        &with_reason,
    )
    .unwrap()
    .order;
    assert_eq!(rejected.status, OrderStatus::Rejected);
    assert_eq!(
        rejected.history.last().unwrap().reason.as_deref(),
        Some("too_busy")
    );
    // A reason on any other move is refused.
    let err = transition(
        &placed,
        T::Accept,
        &kitchen(),
        &mak_cik(),
        &settings(),
        noon(),
        &with_reason,
    )
    .unwrap_err();
    assert_eq!(err.code, ErrorCode::ValidationFailed);
    let reasons: Vec<_> = [
        RejectionReason::SoldOut,
        RejectionReason::TooBusy,
        RejectionReason::ClosingSoon,
        RejectionReason::CannotDeliverToAddress,
    ]
    .iter()
    .map(|r| serde_json::to_value(r).unwrap())
    .collect();
    assert_eq!(
        reasons,
        [
            "sold_out",
            "too_busy",
            "closing_soon",
            "cannot_deliver_to_address"
        ]
    );
}

#[test]
fn ut_auth_03_roles_and_stalls_are_enforced_by_the_engine() {
    let placed = placed_order();
    let try_move = |action: T, actor: &Actor| {
        transition(
            &placed,
            action,
            actor,
            &mak_cik(),
            &settings(),
            noon(),
            &TransitionOptions::default(),
        )
        .map(|_| ())
        .map_err(|e| e.code)
    };
    // The owner can work the kitchen too.
    assert!(try_move(T::Accept, &staff(ActorRole::Owner, "mak-cik")).is_ok());
    // Another stall's kitchen can't even see the order.
    assert_eq!(
        try_move(T::Accept, &staff(ActorRole::Kitchen, "ah-seng")),
        Err(ErrorCode::NotFound)
    );
    // Customers can't accept, kitchens can't cancel, admins can't move orders.
    assert_eq!(try_move(T::Accept, &customer()), Err(ErrorCode::Forbidden));
    assert_eq!(try_move(T::Cancel, &kitchen()), Err(ErrorCode::Forbidden));
    assert_eq!(try_move(T::Accept, &admin()), Err(ErrorCode::Forbidden));
    // Another customer's order is invisible.
    assert_eq!(
        try_move(T::Cancel, &other_customer()),
        Err(ErrorCode::NotFound)
    );
    // Only the delivery provider or the system moves delivery steps.
    assert_eq!(try_move(T::PickUp, &kitchen()), Err(ErrorCode::Forbidden));
    // Suspended stalls take no kitchen moves.
    let mut suspended = mak_cik();
    suspended.suspended = true;
    let err = transition(
        &placed,
        T::Accept,
        &kitchen(),
        &suspended,
        &settings(),
        noon(),
        &TransitionOptions::default(),
    )
    .unwrap_err();
    assert_eq!(err.code, ErrorCode::Forbidden);
    // The stall passed in must be the order's stall.
    let err = transition(
        &placed,
        T::Accept,
        &kitchen(),
        &ah_seng_menu().stall,
        &settings(),
        noon(),
        &TransitionOptions::default(),
    )
    .unwrap_err();
    assert_eq!(err.code, ErrorCode::ValidationFailed);
}

#[test]
fn ut_auth_03_permission_matrix() {
    let stall_res = Resource {
        stall_id: Some("mak-cik".into()),
        customer_id: None,
    };
    let order_res = Resource {
        stall_id: Some("mak-cik".into()),
        customer_id: Some("cust-1".into()),
    };
    let none = Resource::default();
    let owner = staff(ActorRole::Owner, "mak-cik");
    let k = kitchen();
    let ok = |a: &Actor, act, r: &Resource| authorize(a, act, r).is_ok();

    assert!(ok(&anonymous(), CoreAction::UseCart, &none));
    assert!(ok(&customer(), CoreAction::UseCart, &none));
    assert!(!ok(&k, CoreAction::UseCart, &none));
    assert!(ok(&customer(), CoreAction::PlaceOrder, &none));
    assert!(!ok(&anonymous(), CoreAction::PlaceOrder, &none));
    assert!(ok(&customer(), CoreAction::ManageAddresses, &none));
    assert!(ok(&customer(), CoreAction::DeleteAccount, &none));
    assert!(!ok(&admin(), CoreAction::DeleteAccount, &none));

    assert!(ok(&owner, CoreAction::ManageMenu, &stall_res));
    assert!(ok(&owner, CoreAction::ManageStaff, &stall_res));
    assert!(ok(&owner, CoreAction::ManageStallSettings, &stall_res));
    assert!(!ok(&k, CoreAction::ManageMenu, &stall_res));
    assert!(!ok(
        &staff(ActorRole::Owner, "ah-seng"),
        CoreAction::ManageMenu,
        &stall_res
    ));

    assert!(ok(&admin(), CoreAction::AdministerStalls, &none));
    assert!(ok(&admin(), CoreAction::ManagePlatformSettings, &none));
    assert!(!ok(&owner, CoreAction::AdministerStalls, &none));

    assert!(ok(&customer(), CoreAction::ViewOrder, &order_res));
    assert!(ok(&k, CoreAction::ViewOrder, &order_res));
    assert!(ok(&admin(), CoreAction::ViewOrder, &order_res));
    assert!(!ok(&anonymous(), CoreAction::ViewOrder, &order_res));
    assert_eq!(
        authorize(&other_customer(), CoreAction::ViewOrder, &order_res)
            .unwrap_err()
            .code,
        ErrorCode::NotFound
    );
    assert!(ok(&provider(), CoreAction::Deliver, &order_res));
    assert!(ok(&customer(), CoreAction::Rate, &order_res));
}

#[test]
fn allowed_actions_drive_the_buttons() {
    let placed = placed_order();
    assert_eq!(
        allowed_actions(&placed, &kitchen(), noon()),
        [OrderAction::Accept, OrderAction::Reject]
    );
    assert_eq!(
        allowed_actions(&placed, &customer(), noon()),
        [OrderAction::Cancel]
    );
    assert!(allowed_actions(&placed, &other_customer(), noon()).is_empty());
    assert!(allowed_actions(&placed, &admin(), noon()).is_empty());
    let delivered = delivered_order();
    assert_eq!(
        allowed_actions(&delivered, &customer(), noon().plus_minutes(20)),
        [OrderAction::Rate]
    );
}

#[test]
fn ut_core_13_rating_once_within_seven_days_updates_the_average() {
    let delivered = delivered_order();
    let delivered_at = delivered.delivered_at().unwrap();
    let mut stall = mak_cik();
    stall.summary.rating_total = 8;
    stall.summary.rating_count = 2;

    // Exactly 604 800 s after delivery is still allowed.
    let last_moment = Timestamp::from_millis(delivered_at.millis() + 604_800_000);
    let rated = rate(&delivered, &stall, 5, &customer(), last_moment).unwrap();
    assert_eq!(rated.order.rating, Some(5));
    assert_eq!(rated.order.version, delivered.version + 1);
    assert_eq!(rated.stall.summary.rating_count, 3);
    assert_eq!(rated.stall.summary.rating_total, 13);
    assert_eq!(rated.stall.summary.rating_avg_x100, Some(433));
    assert_eq!(
        serde_json::to_value(&rated.event).unwrap()["type"],
        "order.rated"
    );

    // One second later is too late.
    let too_late = Timestamp::from_millis(last_moment.millis() + 1_000);
    assert_eq!(
        rate(&delivered, &stall, 5, &customer(), too_late)
            .unwrap_err()
            .code,
        ErrorCode::RatingWindowClosed
    );
    // Only once.
    assert_eq!(
        rate(&rated.order, &stall, 4, &customer(), last_moment)
            .unwrap_err()
            .code,
        ErrorCode::AlreadyRated
    );
    // Only 1 to 5 stars.
    for stars in [0, 6] {
        assert_eq!(
            rate(&delivered, &stall, stars, &customer(), last_moment)
                .unwrap_err()
                .code,
            ErrorCode::ValidationFailed
        );
    }
    // Only delivered orders, only by their customer.
    assert_eq!(
        rate(&placed_order(), &stall, 5, &customer(), noon())
            .unwrap_err()
            .code,
        ErrorCode::InvalidTransition
    );
    assert_eq!(
        rate(&delivered, &stall, 5, &other_customer(), last_moment)
            .unwrap_err()
            .code,
        ErrorCode::NotFound
    );
    assert_eq!(
        rate(&delivered, &stall, 5, &kitchen(), last_moment)
            .unwrap_err()
            .code,
        ErrorCode::Forbidden
    );
    assert_eq!(
        rate(
            &delivered,
            &ah_seng_menu().stall,
            5,
            &customer(),
            last_moment
        )
        .unwrap_err()
        .code,
        ErrorCode::ValidationFailed
    );
}

#[test]
fn reorder_fills_the_cart_and_lists_what_was_skipped() {
    let order = placed_order();
    let menu = mak_cik_menu();
    let new_ids = ["n1".to_owned(), "n2".to_owned()];
    let r = reorder(&order, &menu, &Cart::empty(noon()), &new_ids, noon());
    assert_eq!(r.added_lines, 2);
    assert!(r.skipped.is_empty());
    assert_eq!(r.cart.lines[0].line_id, "n1");
    assert_eq!(r.cart.lines[0].option_ids, ["egg", "pedas"]);

    // Teh tarik sold out, nasi lemak's egg option removed; another stall's cart is replaced.
    let mut changed = menu.clone();
    changed.sections[0].items[1].available = false;
    changed.sections[0].items[0].option_groups[1]
        .choices
        .remove(0);
    let other = fos_core::cart::cart_add(
        &Cart::empty(noon()),
        &ah_seng_menu(),
        &add("ckt", &[], 1),
        "x",
        noon(),
    )
    .unwrap();
    let r = reorder(&order, &changed, &other, &[], noon());
    assert_eq!(r.added_lines, 0);
    assert_eq!(r.skipped.len(), 2);
    assert!(
        r.skipped
            .iter()
            .all(|s| s.reason == SkipReason::Unavailable)
    );

    let mut removed = menu.clone();
    removed.sections[0].items.remove(1);
    let r = reorder(&order, &removed, &other, &new_ids, noon());
    assert_eq!(r.added_lines, 1);
    assert_eq!(r.cart.stall_id.as_deref(), Some("mak-cik"));
    assert_eq!(r.skipped[0].reason, SkipReason::Removed);

    let r = reorder(
        &order,
        &menu,
        &Cart::empty(noon()),
        &new_ids,
        ts("2026-12-20T15:00:00Z"),
    );
    assert!(
        r.skipped
            .iter()
            .all(|s| s.reason == SkipReason::StallClosed)
    );
    let r = reorder(
        &order,
        &ah_seng_menu(),
        &Cart::empty(noon()),
        &new_ids,
        noon(),
    );
    assert!(r.skipped.iter().all(|s| s.reason == SkipReason::Removed));

    // A merge past 20 skips the line instead of failing the whole reorder.
    let full = fos_core::cart::cart_add(
        &Cart::empty(noon()),
        &menu,
        &add("teh-tarik", &[], 20),
        "t",
        noon(),
    )
    .unwrap();
    let r = reorder(&order, &menu, &full, &new_ids, noon());
    assert_eq!(r.added_lines, 1);
    assert_eq!(r.skipped[0].item_id, "teh-tarik");
}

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
