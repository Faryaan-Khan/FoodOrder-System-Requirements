//! Orders: their shape, placing them and the delivery estimate
//! (FR05, FR06, FR09, NFR05).
//!
//! Status names cover the whole journey so stored orders never change
//! shape; the moves between them arrive with order tracking.

use serde::{Deserialize, Serialize};

use crate::{
    auth::{Account, Actor, ActorRole, Address, CoreAction, Resource, authorize},
    cart::Cart,
    catalogue::{Stall, open_state},
    error::{EngineError, EngineResult, ErrorCode, FieldError},
    menu::Menu,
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
