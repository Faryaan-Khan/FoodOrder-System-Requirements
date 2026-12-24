//! Shared fixtures: a hawker centre with two stalls, people and a clock.
#![allow(dead_code)]

use fos_core::{
    Sen, Timestamp,
    auth::{Account, Actor, ActorRole, Address, Role},
    cart::{AddToCartInput, Cart, cart_add},
    catalogue::{OpenState, OpeningPeriod, Stall, StallSummary, Weekday},
    menu::{DietaryTag, Menu, MenuItem, MenuSection, OptionChoice, OptionGroup},
    order::{Order, OrderIds, PaymentChoice, PaymentMethod, PlaceOrderInput, place_order},
    pricing::price_cart,
    settings::PlatformSettings,
};

pub fn ts(s: &str) -> Timestamp {
    s.parse().unwrap()
}

/// Sunday 20 December 2026, 12:00 in Kuala Lumpur.
pub fn noon() -> Timestamp {
    ts("2026-12-20T04:00:00Z")
}

pub fn settings() -> PlatformSettings {
    PlatformSettings::defaults(ts("2026-12-01T00:00:00Z"))
}

const DAYS: [Weekday; 7] = [
    Weekday::Mon,
    Weekday::Tue,
    Weekday::Wed,
    Weekday::Thu,
    Weekday::Fri,
    Weekday::Sat,
    Weekday::Sun,
];

pub fn daily(open: &str, close: &str) -> Vec<OpeningPeriod> {
    DAYS.iter()
        .map(|&day| OpeningPeriod {
            day,
            open: open.into(),
            close: close.into(),
        })
        .collect()
}

pub fn stall(id: &str, name: &str, cuisine: &str) -> Stall {
    Stall {
        summary: StallSummary {
            id: id.into(),
            name: name.into(),
            slug: name.to_lowercase().replace(' ', "-"),
            cuisine: cuisine.into(),
            image_url: None,
            rating_avg_x100: None,
            rating_count: 0,
            rating_total: 0,
            delivery_fee_sen: Sen::rm(2, 0),
            eta_minutes: 0,
            open_state: OpenState::Closed { opens_at: None },
            dietary_tags: vec![],
        },
        prep_minutes: 10,
        opening_hours: daily("07:00", "22:00"),
        paused: false,
        suspended: false,
    }
}

pub fn choice(id: &str, name: &str, delta: Sen) -> OptionChoice {
    OptionChoice {
        id: id.into(),
        name: name.into(),
        price_delta_sen: delta,
    }
}

pub fn item(id: &str, stall_id: &str, name: &str, price: Sen) -> MenuItem {
    MenuItem {
        id: id.into(),
        stall_id: stall_id.into(),
        section_id: "mains".into(),
        name: name.into(),
        description: None,
        price_sen: price,
        image_url: None,
        tags: vec![],
        available: true,
        option_groups: vec![],
        sort_order: 0,
    }
}

/// Nasi lemak (RM 8.50): exactly one spice level, up to two add-ons.
pub fn nasi_lemak() -> MenuItem {
    let mut i = item(
        "nasi-lemak",
        "mak-cik",
        "Nasi lemak ayam goreng",
        Sen::rm(8, 50),
    );
    i.tags = vec![DietaryTag::Halal, DietaryTag::Spicy];
    i.option_groups = vec![
        OptionGroup {
            id: "spice".into(),
            name: "Spice level".into(),
            min_select: 1,
            max_select: 1,
            choices: vec![
                choice("mild", "Mild", Sen::ZERO),
                choice("pedas", "Pedas", Sen::ZERO),
            ],
        },
        OptionGroup {
            id: "addons".into(),
            name: "Add-ons".into(),
            min_select: 0,
            max_select: 2,
            choices: vec![
                choice("egg", "Telur mata", Sen::rm(1, 50)),
                choice("sambal", "Extra sambal", Sen::rm(1, 0)),
                choice("rendang", "Rendang", Sen::rm(5, 0)),
            ],
        },
    ];
    i
}

/// Mak Cik's stall: nasi lemak, teh tarik, and roti canai (sold out).
pub fn mak_cik_menu() -> Menu {
    let mut teh = item("teh-tarik", "mak-cik", "Teh tarik", Sen::rm(2, 80));
    teh.tags = vec![DietaryTag::Halal, DietaryTag::Vegetarian];
    let mut roti = item("roti", "mak-cik", "Roti canai", Sen::rm(1, 80));
    roti.available = false;
    roti.tags = vec![DietaryTag::Vegan];
    Menu {
        stall: stall("mak-cik", "Mak Cik Nasi Lemak", "Malay"),
        sections: vec![MenuSection {
            id: "mains".into(),
            stall_id: "mak-cik".into(),
            name: "Mains".into(),
            sort_order: 0,
            items: vec![nasi_lemak(), teh, roti],
        }],
        updated_at: ts("2026-12-01T00:00:00Z"),
    }
}

/// Ah Seng's char kway teow stall.
pub fn ah_seng_menu() -> Menu {
    Menu {
        stall: stall("ah-seng", "Ah Seng Char Kway Teow", "Chinese"),
        sections: vec![MenuSection {
            id: "noodles".into(),
            stall_id: "ah-seng".into(),
            name: "Noodles".into(),
            sort_order: 0,
            items: vec![item("ckt", "ah-seng", "Char kway teow", Sen::rm(9, 0))],
        }],
        updated_at: ts("2026-12-01T00:00:00Z"),
    }
}

pub fn customer() -> Actor {
    Actor {
        account_id: Some("cust-1".into()),
        role: ActorRole::Customer,
        stall_id: None,
    }
}

pub fn other_customer() -> Actor {
    Actor {
        account_id: Some("cust-2".into()),
        role: ActorRole::Customer,
        stall_id: None,
    }
}

pub fn staff(role: ActorRole, stall_id: &str) -> Actor {
    Actor {
        account_id: Some(format!("{stall_id}-{role:?}")),
        role,
        stall_id: Some(stall_id.into()),
    }
}

pub fn anonymous() -> Actor {
    Actor {
        account_id: None,
        role: ActorRole::Anonymous,
        stall_id: None,
    }
}

pub fn admin() -> Actor {
    Actor {
        account_id: Some("admin".into()),
        role: ActorRole::Admin,
        stall_id: None,
    }
}

pub fn provider() -> Actor {
    Actor {
        account_id: None,
        role: ActorRole::DeliveryProvider,
        stall_id: None,
    }
}

pub fn customer_account() -> Account {
    Account {
        id: "cust-1".into(),
        role: Role::Customer,
        name: "Aisyah".into(),
        email: "aisyah@example.com".into(),
        stall_id: None,
        created_at: ts("2026-12-01T00:00:00Z"),
        must_change_password: false,
    }
}

pub fn hostel() -> Address {
    Address {
        id: "addr-1".into(),
        label: "Hostel".into(),
        line1: "Block C, AIU".into(),
        line2: None,
        postcode: "06010".into(),
        city: "Alor Setar".into(),
        is_default: true,
    }
}

pub fn add(item_id: &str, options: &[&str], quantity: u32) -> AddToCartInput {
    AddToCartInput {
        item_id: item_id.into(),
        option_ids: options.iter().map(|s| (*s).to_owned()).collect(),
        quantity,
        note: None,
        replace_other_stall: false,
    }
}

/// A cart with two nasi lemak (pedas + egg) and one teh tarik.
pub fn full_cart() -> Cart {
    let menu = mak_cik_menu();
    let cart = cart_add(
        &Cart::empty(noon()),
        &menu,
        &add("nasi-lemak", &["pedas", "egg"], 2),
        "l1",
        noon(),
    )
    .unwrap();
    cart_add(&cart, &menu, &add("teh-tarik", &[], 1), "l2", noon()).unwrap()
}

pub fn place_input(cart: Cart) -> PlaceOrderInput {
    let menu = mak_cik_menu();
    let total = price_cart(&cart, Some(&menu), &settings(), true, true, noon()).total_sen;
    PlaceOrderInput {
        cart,
        menu,
        settings: settings(),
        actor: customer(),
        customer: customer_account(),
        address: hostel(),
        payment: PaymentChoice {
            method: PaymentMethod::CashOnDelivery,
        },
        expected_total_sen: total,
        ids: OrderIds {
            order_id: "order-1".into(),
            number: "A001".into(),
        },
        now: noon(),
    }
}

/// A freshly placed order for the full cart.
pub fn placed_order() -> Order {
    place_order(&place_input(full_cart())).unwrap().order
}
