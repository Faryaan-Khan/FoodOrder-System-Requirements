//! Orders: placing, the state machine with role checks, the simulated
//! delivery plan, estimates, rating and reorder
//! (FR05, FR06, FR09, FR10, FR12, FR14, FR15, FR17, FR19, NFR05, NFR12).
//!
//! ```text
//!          kitchen         kitchen          kitchen        delivery        delivery         delivery
//! placed ─────────▶ accepted ──────▶ preparing ──────▶ ready ──────▶ picked_up ──────▶ on_the_way ──────▶ delivered
//!   │ │                │
//!   │ └─ customer ─────┴──▶ cancelled
//!   └─── kitchen ─────────▶ rejected (reason required)
//! ```
//!
//! Status only moves forward, and every move is checked here, in the engine:
//! the actor's role and stall, the order's current status and its version.

use serde::{Deserialize, Serialize};

use crate::{
    auth::{Account, Actor, ActorRole, Address, CoreAction, Resource, authorize},
    cart::{AddToCartInput, Cart, cart_add},
    catalogue::{Stall, open_state, rating_avg_x100},
    error::{EngineError, EngineResult, ErrorCode, FieldError},
    menu::{Menu, validate_option_selection},
    money::Sen,
    pricing::{CartPricing, price_cart},
    settings::PlatformSettings,
    time::Timestamp,
};

/// Where an order is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OrderStatus {
    Placed,
    Accepted,
    Preparing,
    Ready,
    PickedUp,
    OnTheWay,
    Delivered,
    Rejected,
    Cancelled,
}

impl OrderStatus {
    /// No further moves are possible.
    #[must_use]
    pub const fn is_final(self) -> bool {
        matches!(self, Self::Delivered | Self::Rejected | Self::Cancelled)
    }

    /// The label a customer sees.
    #[must_use]
    pub const fn label(self) -> &'static str {
        match self {
            Self::Placed => "placed",
            Self::Accepted => "accepted",
            Self::Preparing => "being prepared",
            Self::Ready => "ready",
            Self::PickedUp => "picked up",
            Self::OnTheWay => "on the way",
            Self::Delivered => "delivered",
            Self::Rejected => "rejected",
            Self::Cancelled => "cancelled",
        }
    }
}

/// Why the kitchen turned an order down: a fixed list (FR14).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RejectionReason {
    SoldOut,
    TooBusy,
    ClosingSoon,
    CannotDeliverToAddress,
}

impl RejectionReason {
    /// The code stored in the order's history.
    #[must_use]
    pub const fn code(self) -> &'static str {
        match self {
            Self::SoldOut => "sold_out",
            Self::TooBusy => "too_busy",
            Self::ClosingSoon => "closing_soon",
            Self::CannotDeliverToAddress => "cannot_deliver_to_address",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PaymentMethod {
    CashOnDelivery,
    CardSimulated,
}

/// How the customer pays. Card details never reach the engine (FR09).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct PaymentChoice {
    pub method: PaymentMethod,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PaymentStatus {
    DueOnDelivery,
    PaidSimulated,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Payment {
    pub method: PaymentMethod,
    pub status: PaymentStatus,
}

/// One entry in the order's timeline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StatusEvent {
    pub from: Option<OrderStatus>,
    pub to: OrderStatus,
    pub actor: ActorRole,
    pub at: Timestamp,
    /// Rejection reason code, if any.
    pub reason: Option<String>,
}

/// A line as ordered. A snapshot: later menu edits do not change it (FR16).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OrderLine {
    pub item_id: String,
    /// Sorted; used by reorder (FR10).
    pub option_ids: Vec<String>,
    pub name: String,
    pub option_names: Vec<String>,
    pub unit_price_sen: Sen,
    pub quantity: u32,
    pub line_total_sen: Sen,
    pub note: Option<String>,
}

/// When the simulated provider moves the order (FR06).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeliveryPlan {
    pub picked_up_at: Timestamp,
    pub on_the_way_at: Timestamp,
    pub delivered_at: Timestamp,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AddressSnapshot {
    pub label: String,
    pub line1: String,
    pub line2: Option<String>,
    pub postcode: String,
    pub city: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Order {
    pub id: String,
    /// Short number shown to customer and kitchen, unique per stall per day.
    pub number: String,
    pub customer_id: String,
    pub customer_name: String,
    pub stall_id: String,
    pub stall_name: String,
    pub status: OrderStatus,
    /// Starts at 1 and increases on every change.
    pub version: u32,
    pub lines: Vec<OrderLine>,
    pub subtotal_sen: Sen,
    pub delivery_fee_sen: Sen,
    pub service_fee_sen: Sen,
    pub total_sen: Sen,
    pub payment: Payment,
    pub address: AddressSnapshot,
    pub placed_at: Timestamp,
    /// Recalculated on every status change (FR06).
    pub estimated_delivery_at: Timestamp,
    pub delivery_plan: Option<DeliveryPlan>,
    pub history: Vec<StatusEvent>,
    pub rating: Option<u8>,
}

impl Order {
    /// When the order reached Delivered, from its history.
    #[must_use]
    pub fn delivered_at(&self) -> Option<Timestamp> {
        self.history
            .iter()
            .rev()
            .find(|e| e.to == OrderStatus::Delivered)
            .map(|e| e.at)
    }

    fn resource(&self) -> Resource {
        Resource {
            stall_id: Some(self.stall_id.clone()),
            customer_id: Some(self.customer_id.clone()),
        }
    }
}

/// Published after a change is committed (NFR11).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum EngineEvent {
    #[serde(rename = "order.placed")]
    OrderPlaced { order: Box<Order> },
    #[serde(rename = "order.status_changed")]
    OrderStatusChanged {
        order: Box<Order>,
        from: OrderStatus,
        to: OrderStatus,
    },
    #[serde(rename = "order.rated")]
    OrderRated { order: Box<Order> },
    #[serde(rename = "menu.changed")]
    MenuChanged {
        stall_id: String,
        updated_at: Timestamp,
    },
    #[serde(rename = "stall.changed")]
    StallChanged { stall_id: String },
    #[serde(rename = "settings.changed")]
    SettingsChanged { settings: PlatformSettings },
    #[serde(rename = "session.ended")]
    SessionEnded { account_id: String },
    #[serde(rename = "centre.reset")]
    CentreReset,
}

/// A changed order and the event announcing it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Transitioned {
    pub order: Order,
    pub event: EngineEvent,
}

/// Rejected unless the order is still exactly `expected`.
fn check_version(order: &Order, expected: Option<u32>) -> EngineResult<()> {
    match expected {
        Some(v) if v != order.version => Err(EngineError::new(
            ErrorCode::VersionConflict,
            "This order changed since you last saw it.",
        )
        .with_current(order.clone())),
        _ => Ok(()),
    }
}

/* ------------------------------------------------------------- Placing */

/// New ids from the host.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OrderIds {
    pub order_id: String,
    pub number: String,
}

/// Everything [`place_order`] needs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlaceOrderInput {
    pub cart: Cart,
    pub menu: Menu,
    pub settings: PlatformSettings,
    pub actor: Actor,
    pub customer: Account,
    pub address: Address,
    pub payment: PaymentChoice,
    pub expected_total_sen: Sen,
    pub ids: OrderIds,
    pub now: Timestamp,
}

/// Turns the cart into a placed order (FR05, FR09).
///
/// The customer must be signed in, the stall open and not suspended, and every
/// line available. The cart is priced again from the current menu; if the
/// total differs from what the customer saw the call fails with
/// `price_changed` and carries the new pricing.
pub fn place_order(input: &PlaceOrderInput) -> EngineResult<Transitioned> {
    let pricing = check_order(input)?;
    let PlaceOrderInput {
        cart,
        menu,
        settings,
        customer,
        address,
        payment,
        ids,
        now,
        ..
    } = input;
    let stall = &menu.stall;
    let lines = cart
        .lines
        .iter()
        .zip(&pricing.lines)
        .map(|(line, priced)| OrderLine {
            item_id: line.item_id.clone(),
            option_ids: line.option_ids.clone(),
            name: priced.name.clone(),
            option_names: priced.option_names.clone(),
            unit_price_sen: priced.unit_price_sen,
            quantity: line.quantity,
            line_total_sen: priced.line_total_sen,
            note: line.note.clone(),
        })
        .collect();
    let order = Order {
        id: ids.order_id.clone(),
        number: ids.number.clone(),
        customer_id: customer.id.clone(),
        customer_name: customer.name.clone(),
        stall_id: stall.summary.id.clone(),
        stall_name: stall.summary.name.clone(),
        status: OrderStatus::Placed,
        version: 1,
        lines,
        subtotal_sen: pricing.subtotal_sen,
        delivery_fee_sen: pricing.delivery_fee_sen,
        service_fee_sen: pricing.service_fee_sen,
        total_sen: pricing.total_sen,
        payment: Payment {
            method: payment.method,
            status: match payment.method {
                PaymentMethod::CashOnDelivery => PaymentStatus::DueOnDelivery,
                PaymentMethod::CardSimulated => PaymentStatus::PaidSimulated,
            },
        },
        address: AddressSnapshot {
            label: address.label.clone(),
            line1: address.line1.clone(),
            line2: address.line2.clone(),
            postcode: address.postcode.clone(),
            city: address.city.clone(),
        },
        placed_at: *now,
        estimated_delivery_at: now.plus_minutes(i64::from(eta_minutes(
            OrderStatus::Placed,
            stall,
            settings,
        ))),
        delivery_plan: None,
        history: vec![StatusEvent {
            from: None,
            to: OrderStatus::Placed,
            actor: ActorRole::Customer,
            at: *now,
            reason: None,
        }],
        rating: None,
    };
    Ok(Transitioned {
        event: EngineEvent::OrderPlaced {
            order: Box::new(order.clone()),
        },
        order,
    })
}

/// Every check before an order is placed; returns the fresh pricing.
fn check_order(input: &PlaceOrderInput) -> EngineResult<CartPricing> {
    let PlaceOrderInput {
        cart,
        menu,
        settings,
        actor,
        customer,
        expected_total_sen,
        ids,
        now,
        ..
    } = input;
    authorize(actor, CoreAction::PlaceOrder, &Resource::default())?;
    if actor.account_id.as_deref() != Some(customer.id.as_str()) {
        return Err(EngineError::forbidden());
    }
    if cart.lines.is_empty() {
        return Err(
            EngineError::new(ErrorCode::ValidationFailed, "Your cart is empty.")
                .with_fields(vec![FieldError::new("cart", "add at least one item")]),
        );
    }
    let stall = &menu.stall;
    if cart.stall_id.as_deref() != Some(stall.summary.id.as_str()) {
        return Err(EngineError::new(
            ErrorCode::ValidationFailed,
            "The cart and the menu are for different stalls.",
        ));
    }
    if stall.suspended {
        return Err(EngineError::new(
            ErrorCode::ItemUnavailable,
            format!("{} isn't taking orders.", stall.summary.name),
        ));
    }
    if !open_state(stall, *now).is_open() {
        return Err(EngineError::new(
            ErrorCode::StallClosed,
            format!("{} isn't taking orders right now.", stall.summary.name),
        ));
    }
    let pricing = price_cart(cart, Some(menu), settings, true, true, *now);
    let unavailable: Vec<FieldError> = pricing
        .lines
        .iter()
        .enumerate()
        .filter(|(_, l)| !l.available)
        .map(|(i, l)| FieldError::new(format!("lines[{i}]"), format!("{} isn't available", l.name)))
        .collect();
    if !unavailable.is_empty() {
        return Err(EngineError::new(
            ErrorCode::ItemUnavailable,
            "Some items in your cart aren't available any more.",
        )
        .with_fields(unavailable)
        .with_pricing(pricing));
    }
    if pricing.total_sen != *expected_total_sen {
        return Err(EngineError::new(
            ErrorCode::PriceChanged,
            format!(
                "The total is now {}. Please check your order.",
                pricing.total_sen
            ),
        )
        .with_pricing(pricing));
    }
    if ids.order_id.trim().is_empty() || ids.number.trim().is_empty() {
        return Err(EngineError::new(
            ErrorCode::Internal,
            "Something went wrong. Please try again.",
        ));
    }
    Ok(pricing)
}

/* --------------------------------------------------------- Moving orders */

/// A requested move.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransitionAction {
    Accept,
    Reject,
    StartPreparing,
    MarkReady,
    Cancel,
    /// Delivery provider: ready to picked up.
    PickUp,
    /// Delivery provider: picked up to on the way.
    Depart,
    /// Delivery provider: on the way to delivered.
    Deliver,
}

impl TransitionAction {
    /// Statuses the move starts from, the status it ends in, and the
    /// permission it needs.
    const fn rule(self) -> (&'static [OrderStatus], OrderStatus, CoreAction) {
        use OrderStatus as S;
        match self {
            Self::Accept => (&[S::Placed], S::Accepted, CoreAction::Accept),
            Self::Reject => (&[S::Placed], S::Rejected, CoreAction::Reject),
            Self::StartPreparing => (&[S::Accepted], S::Preparing, CoreAction::StartPreparing),
            Self::MarkReady => (&[S::Preparing], S::Ready, CoreAction::MarkReady),
            Self::Cancel => (&[S::Placed, S::Accepted], S::Cancelled, CoreAction::Cancel),
            Self::PickUp => (&[S::Ready], S::PickedUp, CoreAction::PickUp),
            Self::Depart => (&[S::PickedUp], S::OnTheWay, CoreAction::Depart),
            Self::Deliver => (&[S::OnTheWay], S::Delivered, CoreAction::Deliver),
        }
    }

    const fn is_kitchen_move(self) -> bool {
        matches!(
            self,
            Self::Accept | Self::Reject | Self::StartPreparing | Self::MarkReady
        )
    }
}

/// Extra inputs to [`transition`].
#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
pub struct TransitionOptions {
    /// Required for `reject`, refused otherwise.
    #[serde(default)]
    pub reason: Option<RejectionReason>,
    /// The version the caller last saw; a different one fails with `version_conflict`.
    #[serde(default)]
    pub expected_version: Option<u32>,
    /// Demo speed (default 1). Divides the delivery plan and the estimate together.
    #[serde(default)]
    pub speed: Option<f64>,
}

/// A usable speed factor: finite and positive, at most 3600 (an hour per second).
fn speed_factor(speed: Option<f64>) -> f64 {
    match speed {
        Some(s) if s.is_finite() && s > 0.0 => s.min(3_600.0),
        _ => 1.0,
    }
}

/// `minutes / speed` as an instant after `from`, rounded to the millisecond.
fn after_scaled(from: Timestamp, minutes: f64, speed: f64) -> Timestamp {
    #[allow(clippy::cast_possible_truncation)]
    let ms = (minutes * 60_000.0 / speed).round() as i64;
    Timestamp::from_millis(from.millis().saturating_add(ms))
}

/// Minutes from a status change until delivery (FR05, FR06, FR17), at
/// normal speed: preparation time plus the centre's travel time, less what
/// has already happened.
#[must_use]
pub fn eta_minutes(status: OrderStatus, stall: &Stall, settings: &PlatformSettings) -> u32 {
    let travel = settings.travel_minutes;
    match status {
        OrderStatus::Placed | OrderStatus::Accepted | OrderStatus::Preparing => {
            stall.prep_minutes.saturating_add(travel)
        }
        OrderStatus::Ready => travel,
        // The plan picks up at 20% and departs at 30% of the travel time.
        OrderStatus::PickedUp => travel.saturating_mul(4).div_ceil(5),
        OrderStatus::OnTheWay => travel.saturating_mul(7).div_ceil(10),
        OrderStatus::Delivered | OrderStatus::Rejected | OrderStatus::Cancelled => 0,
    }
}

/// The simulated provider's plan when an order becomes ready at `now`:
/// picked up at 20%, on the way at 30% and delivered at 100% of the travel
/// time, all divided by `speed` (FR06).
fn delivery_plan(now: Timestamp, travel_minutes: u32, speed: f64) -> DeliveryPlan {
    let travel = f64::from(travel_minutes);
    DeliveryPlan {
        picked_up_at: after_scaled(now, travel * 0.2, speed),
        on_the_way_at: after_scaled(now, travel * 0.3, speed),
        delivered_at: after_scaled(now, travel, speed),
    }
}

/// Moves an order one step (FR06, FR12, FR14, FR15).
///
/// Checks, in order: the actor may see and make this move (NFR12), kitchen
/// moves are refused while the stall is suspended (FR18), `expected_version`
/// matches, the move is allowed from the current status, and `reject` has a
/// reason. Each move appends to the history, bumps the version and
/// recalculates the estimate; `mark_ready` also writes the delivery plan.
pub fn transition(
    order: &Order,
    action: TransitionAction,
    actor: &Actor,
    stall: &Stall,
    settings: &PlatformSettings,
    now: Timestamp,
    options: &TransitionOptions,
) -> EngineResult<Transitioned> {
    if stall.summary.id != order.stall_id {
        return Err(EngineError::new(
            ErrorCode::ValidationFailed,
            "That order belongs to another stall.",
        ));
    }
    let (from, to, permission) = action.rule();
    authorize(actor, permission, &order.resource())?;
    if action.is_kitchen_move() && stall.suspended {
        return Err(EngineError::new(
            ErrorCode::Forbidden,
            "This stall is suspended, so it can't take orders.",
        ));
    }
    check_version(order, options.expected_version)?;
    if !from.contains(&order.status) {
        let message = if action == TransitionAction::Cancel {
            format!(
                "This order is {}, so it can no longer be cancelled.",
                order.status.label()
            )
        } else {
            format!(
                "This order is {}, so that step isn't possible.",
                order.status.label()
            )
        };
        return Err(
            EngineError::new(ErrorCode::InvalidTransition, message).with_current(order.clone())
        );
    }
    let reason = match (action, options.reason) {
        (TransitionAction::Reject, Some(r)) => Some(r.code().to_owned()),
        (TransitionAction::Reject, None) => {
            return Err(EngineError::new(
                ErrorCode::ValidationFailed,
                "Choose a reason for rejecting.",
            )
            .with_fields(vec![FieldError::new("reason", "is required")]));
        }
        (_, Some(_)) => {
            return Err(EngineError::new(
                ErrorCode::ValidationFailed,
                "A reason is only given when rejecting.",
            )
            .with_fields(vec![FieldError::new("reason", "must be empty")]));
        }
        (_, None) => None,
    };

    let speed = speed_factor(options.speed);
    let mut next = order.clone();
    next.status = to;
    next.version = order.version.saturating_add(1);
    next.history.push(StatusEvent {
        from: Some(order.status),
        to,
        actor: actor.role,
        at: now,
        reason,
    });
    match to {
        OrderStatus::Ready => {
            let plan = delivery_plan(now, settings.travel_minutes, speed);
            next.estimated_delivery_at = plan.delivered_at;
            next.delivery_plan = Some(plan);
        }
        OrderStatus::PickedUp | OrderStatus::OnTheWay => {
            next.estimated_delivery_at = order.delivery_plan.map_or_else(
                || after_scaled(now, f64::from(eta_minutes(to, stall, settings)), speed),
                |p| p.delivered_at.max(now),
            );
        }
        OrderStatus::Delivered => next.estimated_delivery_at = now,
        // Rejected and cancelled orders keep their last estimate.
        OrderStatus::Rejected | OrderStatus::Cancelled => {}
        OrderStatus::Placed | OrderStatus::Accepted | OrderStatus::Preparing => {
            next.estimated_delivery_at =
                after_scaled(now, f64::from(eta_minutes(to, stall, settings)), speed);
        }
    }
    Ok(Transitioned {
        event: EngineEvent::OrderStatusChanged {
            order: Box::new(next.clone()),
            from: order.status,
            to,
        },
        order: next,
    })
}

/// Delivery steps whose planned time has come, in the order to apply them
/// (FR06). Empty when the order has no plan or is past delivery.
#[must_use]
pub fn due_delivery_steps(order: &Order, now: Timestamp) -> Vec<TransitionAction> {
    let Some(plan) = order.delivery_plan else {
        return Vec::new();
    };
    let steps = [
        (
            OrderStatus::Ready,
            TransitionAction::PickUp,
            plan.picked_up_at,
        ),
        (
            OrderStatus::PickedUp,
            TransitionAction::Depart,
            plan.on_the_way_at,
        ),
        (
            OrderStatus::OnTheWay,
            TransitionAction::Deliver,
            plan.delivered_at,
        ),
    ];
    let Some(start) = steps.iter().position(|(from, _, _)| *from == order.status) else {
        return Vec::new();
    };
    steps[start..]
        .iter()
        .take_while(|(_, _, at)| *at <= now)
        .map(|(_, action, _)| *action)
        .collect()
}

/* ------------------------------------------------------- Actions for views */

/// What the view may offer on an order.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OrderAction {
    Accept,
    Reject,
    StartPreparing,
    MarkReady,
    Cancel,
    Rate,
}

/// The actions `actor` may take on `order` now, for showing buttons (FR12
/// shows Cancel only while it is allowed, FR19 shows Rate only inside the
/// window). The engine checks again before committing.
#[must_use]
pub fn allowed_actions(order: &Order, actor: &Actor, now: Timestamp) -> Vec<OrderAction> {
    let moves = [
        (OrderAction::Accept, TransitionAction::Accept),
        (OrderAction::Reject, TransitionAction::Reject),
        (
            OrderAction::StartPreparing,
            TransitionAction::StartPreparing,
        ),
        (OrderAction::MarkReady, TransitionAction::MarkReady),
        (OrderAction::Cancel, TransitionAction::Cancel),
    ];
    let mut out: Vec<OrderAction> = moves
        .into_iter()
        .filter(|(_, action)| {
            let (from, _, permission) = action.rule();
            from.contains(&order.status) && authorize(actor, permission, &order.resource()).is_ok()
        })
        .map(|(view, _)| view)
        .collect();
    if check_rating(order, actor, now).is_ok() {
        out.push(OrderAction::Rate);
    }
    out
}

/* ---------------------------------------------------------------- Rating */

/// Rating stays open for exactly this long after delivery, inclusive (FR19).
pub const RATING_WINDOW_MS: i64 = 604_800_000;

fn check_rating(order: &Order, actor: &Actor, now: Timestamp) -> EngineResult<Timestamp> {
    authorize(actor, CoreAction::Rate, &order.resource())?;
    let (OrderStatus::Delivered, Some(delivered_at)) = (order.status, order.delivered_at()) else {
        return Err(EngineError::new(
            ErrorCode::InvalidTransition,
            "Only delivered orders can be rated.",
        ));
    };
    if order.rating.is_some() {
        return Err(EngineError::new(
            ErrorCode::AlreadyRated,
            "You've already rated this order.",
        ));
    }
    if now.millis() - delivered_at.millis() > RATING_WINDOW_MS {
        return Err(EngineError::new(
            ErrorCode::RatingWindowClosed,
            "Orders can be rated for 7 days after delivery.",
        ));
    }
    Ok(delivered_at)
}

/// The rated order, the stall with its new average, and the event.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rated {
    pub order: Order,
    pub stall: Stall,
    pub event: EngineEvent,
}

/// Records 1 to 5 stars on a delivered order, once, within 7 days, and
/// updates the stall's exact average (FR19).
pub fn rate(
    order: &Order,
    stall: &Stall,
    stars: u32,
    actor: &Actor,
    now: Timestamp,
) -> EngineResult<Rated> {
    check_rating(order, actor, now)?;
    if stall.summary.id != order.stall_id {
        return Err(EngineError::new(
            ErrorCode::ValidationFailed,
            "That order belongs to another stall.",
        ));
    }
    let Some(stars_u8) = u8::try_from(stars).ok().filter(|s| (1..=5).contains(s)) else {
        return Err(
            EngineError::new(ErrorCode::ValidationFailed, "Choose 1 to 5 stars.")
                .with_fields(vec![FieldError::new("stars", "must be between 1 and 5")]),
        );
    };
    let mut next = order.clone();
    next.rating = Some(stars_u8);
    next.version = order.version.saturating_add(1);

    let mut stall = stall.clone();
    stall.summary.rating_total = stall.summary.rating_total.saturating_add(stars);
    stall.summary.rating_count = stall.summary.rating_count.saturating_add(1);
    stall.summary.rating_avg_x100 =
        rating_avg_x100(stall.summary.rating_total, stall.summary.rating_count);

    Ok(Rated {
        event: EngineEvent::OrderRated {
            order: Box::new(next.clone()),
        },
        order: next,
        stall,
    })
}

/* --------------------------------------------------------------- Reorder */

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkipReason {
    Unavailable,
    Removed,
    StallClosed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SkippedLine {
    pub item_id: String,
    pub name: String,
    pub reason: SkipReason,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReorderResult {
    pub added_lines: u32,
    pub skipped: Vec<SkippedLine>,
    pub cart: Cart,
}

/// Copies a past order into the cart (FR10). Items that sold out, left the
/// menu, or whose choices no longer fit are skipped and listed; if the stall
/// is closed nothing is added. A cart holding another stall's items is
/// replaced, since the customer asked for this order.
#[must_use]
pub fn reorder(
    order: &Order,
    menu: &Menu,
    cart: &Cart,
    new_line_ids: &[String],
    now: Timestamp,
) -> ReorderResult {
    let skip_all = |reason| ReorderResult {
        added_lines: 0,
        skipped: order
            .lines
            .iter()
            .map(|l| SkippedLine {
                item_id: l.item_id.clone(),
                name: l.name.clone(),
                reason,
            })
            .collect(),
        cart: cart.clone(),
    };
    if menu.stall.summary.id != order.stall_id || menu.stall.suspended {
        return skip_all(SkipReason::Removed);
    }
    if !open_state(&menu.stall, now).is_open() {
        return skip_all(SkipReason::StallClosed);
    }

    let mut working = cart.clone();
    let mut added = 0;
    let mut skipped = Vec::new();
    for (i, line) in order.lines.iter().enumerate() {
        let skip = |reason| SkippedLine {
            item_id: line.item_id.clone(),
            name: line.name.clone(),
            reason,
        };
        let Some(item) = menu.item(&line.item_id) else {
            skipped.push(skip(SkipReason::Removed));
            continue;
        };
        if !item.available || validate_option_selection(item, &line.option_ids).is_err() {
            skipped.push(skip(SkipReason::Unavailable));
            continue;
        }
        let fallback = format!("{}:{i}", order.id);
        let line_id = new_line_ids
            .get(i)
            .map_or(fallback.as_str(), String::as_str);
        let input = AddToCartInput {
            item_id: line.item_id.clone(),
            option_ids: line.option_ids.clone(),
            quantity: line.quantity,
            note: line.note.clone(),
            replace_other_stall: true,
        };
        match cart_add(&working, menu, &input, line_id, now) {
            Ok(next) => {
                working = next;
                added += 1;
            }
            Err(_) => skipped.push(skip(SkipReason::Unavailable)),
        }
    }
    ReorderResult {
        added_lines: added,
        skipped,
        cart: working,
    }
}

/* ------------------------------------------------------------- Privacy */

/// Strips personal details from a past order when its customer deletes their
/// account: the name becomes "Deleted customer" and the address is cleared,
/// leaving items, amounts and times for the stall (NFR05).
#[must_use]
pub fn anonymise_order(order: &Order) -> Order {
    let mut next = order.clone();
    "Deleted customer".clone_into(&mut next.customer_name);
    next.address = AddressSnapshot {
        label: String::new(),
        line1: String::new(),
        line2: None,
        postcode: String::new(),
        city: String::new(),
    };
    next
}
