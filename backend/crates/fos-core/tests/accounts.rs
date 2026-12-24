//! Permissions (UT-AUTH-03, NFR12), account and address rules (FR01, FR11)
//! and settings (FR05, FR16, FR17).

mod common;
use common::*;
use fos_core::{
    ErrorCode,
    auth::{
        Actor, ActorRole, AddressInput, CoreAction, RegisterInput, Resource, authorize,
        can_load_sample, can_remove_sample, email_looks_valid, next_default_address,
        validate_address, validate_centre_setup, validate_password_change, validate_registration,
    },
    catalogue::{OpeningPeriod, Weekday},
    menu::{
        ChoiceInput, DietaryTag, MenuItemInput, OptionGroupInput, build_menu_item,
        ids_needed_for_item, validate_menu_item,
    },
    settings::{
        PlatformSettingsInput, StallSettingsInput, validate_platform_settings,
        validate_stall_settings,
    },
};

/// UT-AUTH-01
#[test]
fn fr01_registration_rules() {
    let good = RegisterInput {
        name: "Aisyah".into(),
        email: "aisyah@student.aiu.edu.my".into(),
        password: "12345678".into(),
    };
    assert!(validate_registration(&good).is_ok());
    let bad = RegisterInput {
        name: "  ".into(),
        email: "aisyah@aiu".into(),
        password: "short".into(),
    };
    let err = validate_registration(&bad).unwrap_err();
    assert_eq!(err.code, ErrorCode::ValidationFailed);
    let fields: Vec<_> = err.field_errors.iter().map(|f| f.field.as_str()).collect();
    assert_eq!(fields, ["name", "email", "password"]);
    let long = RegisterInput {
        name: "x".repeat(81),
        ..good.clone()
    };
    assert_eq!(
        validate_registration(&long).unwrap_err().field_errors[0].field,
        "name"
    );
    // Boundaries: 80 characters is the longest name, counted after trimming.
    let longest = RegisterInput {
        name: format!("  {}  ", "x".repeat(80)),
        ..good.clone()
    };
    assert!(validate_registration(&longest).is_ok());
    // 8 characters is the shortest password; 7 is refused.
    let seven = RegisterInput {
        password: "1234567".into(),
        ..good.clone()
    };
    let err = validate_registration(&seven).unwrap_err();
    let fields: Vec<_> = err.field_errors.iter().map(|f| f.field.as_str()).collect();
    assert_eq!(fields, ["password"]);
    // Spaces around the email are trimmed, not refused.
    let padded = RegisterInput {
        email: "  aisyah@student.aiu.edu.my  ".into(),
        ..good
    };
    assert!(validate_registration(&padded).is_ok());
    for bad in [
        "",
        "no-at.com",
        "@aiu.edu",
        "a@b@c.com",
        "a b@c.com",
        "a@.com",
        "a@com.",
    ] {
        assert!(!email_looks_valid(bad), "{bad}");
    }
}

/// UT-ACC-01
#[test]
fn fr11_address_rules_and_next_default() {
    let input = AddressInput {
        label: "Hostel".into(),
        line1: "Block C".into(),
        line2: None,
        postcode: "06010".into(),
        city: "Alor Setar".into(),
        make_default: Some(true),
    };
    assert!(validate_address(&input).is_ok());
    for postcode in ["6010", "060100", "06O10", ""] {
        let bad = AddressInput {
            postcode: postcode.into(),
            ..input.clone()
        };
        assert_eq!(
            validate_address(&bad).unwrap_err().field_errors[0].field,
            "postcode"
        );
    }
    let empty = AddressInput {
        label: String::new(),
        line1: String::new(),
        line2: Some("x".repeat(121)),
        postcode: "06010".into(),
        city: String::new(),
        make_default: None,
    };
    assert_eq!(validate_address(&empty).unwrap_err().field_errors.len(), 4);

    let mut a = hostel();
    a.is_default = false;
    a.id = "a".into();
    let mut b = a.clone();
    b.id = "b".into();
    let order = ["a".to_owned(), "gone".to_owned(), "b".to_owned()];
    // The most recently added remaining address becomes default.
    assert_eq!(
        next_default_address(&[a.clone(), b.clone()], &order).as_deref(),
        Some("b")
    );
    assert_eq!(
        next_default_address(&[a.clone()], &order).as_deref(),
        Some("a")
    );
    assert_eq!(next_default_address(&[], &order), None);
    // An unknown order falls back to the last one given; an existing default stays.
    assert_eq!(
        next_default_address(&[a.clone(), b.clone()], &[]).as_deref(),
        Some("b")
    );
    a.is_default = true;
    assert_eq!(next_default_address(&[a, b], &order).as_deref(), Some("a"));
}

fn item_input() -> MenuItemInput {
    MenuItemInput {
        section_id: "mains".into(),
        name: " Mee goreng ".into(),
        description: Some("  ".into()),
        price_sen: 750,
        image_url: None,
        tags: vec![DietaryTag::Spicy, DietaryTag::Halal, DietaryTag::Spicy],
        option_groups: vec![OptionGroupInput {
            name: "Size".into(),
            min_select: 1,
            max_select: 1,
            choices: vec![
                ChoiceInput {
                    name: "Regular".into(),
                    price_delta_sen: 0,
                },
                ChoiceInput {
                    name: "Large".into(),
                    price_delta_sen: 200,
                },
            ],
        }],
        sort_order: None,
    }
}

/// FR16 (menu management; no test case ID yet)
#[test]
fn fr16_menu_item_rules() {
    assert!(validate_menu_item(&item_input()).is_ok());
    let mut bad = item_input();
    bad.price_sen = 100_000;
    bad.name = String::new();
    bad.section_id = " ".into();
    bad.description = Some("d".repeat(401));
    bad.option_groups[0].min_select = 3;
    bad.option_groups[0].max_select = 0;
    bad.option_groups[0].choices[0].price_delta_sen = 100_000;
    bad.option_groups.push(OptionGroupInput {
        name: "Empty".into(),
        min_select: 2,
        max_select: 2,
        choices: vec![],
    });
    let err = validate_menu_item(&bad).unwrap_err();
    let fields: Vec<_> = err.field_errors.iter().map(|f| f.field.as_str()).collect();
    for expected in [
        "name",
        "section_id",
        "description",
        "price_sen",
        "option_groups[0].max_select",
        "option_groups[0].min_select",
        "option_groups[0].choices[0].price_delta_sen",
        "option_groups[1].choices",
        "option_groups[1].min_select",
    ] {
        assert!(
            fields.contains(&expected),
            "missing {expected} in {fields:?}"
        );
    }
    let mut boundary = item_input();
    boundary.price_sen = 99_999;
    assert!(validate_menu_item(&boundary).is_ok());
}

/// FR16 (menu management; no test case ID yet)
#[test]
fn fr16_build_menu_item_assigns_ids_and_keeps_edits_stable() {
    let input = item_input();
    assert_eq!(ids_needed_for_item(&input), 4);
    let pool: Vec<String> = ["i", "g", "c1", "c2"]
        .iter()
        .map(|s| (*s).to_owned())
        .collect();
    let built = build_menu_item(&input, "mak-cik", &pool, None).unwrap();
    assert_eq!(built.id, "i");
    assert_eq!(built.name, "Mee goreng");
    assert_eq!(built.description, None);
    assert_eq!(built.tags, [DietaryTag::Halal, DietaryTag::Spicy]);
    assert_eq!(built.option_groups[0].id, "g");
    assert_eq!(built.option_groups[0].choices[1].id, "c2");
    assert!(built.available);

    let mut existing = built.clone();
    existing.available = false;
    existing.sort_order = 7;
    let edited = build_menu_item(&input, "mak-cik", &pool, Some(&existing)).unwrap();
    assert_eq!(edited.id, "i");
    assert!(!edited.available);
    assert_eq!(edited.sort_order, 7);

    assert_eq!(
        build_menu_item(&input, "mak-cik", &pool[..3], None)
            .unwrap_err()
            .code,
        ErrorCode::Internal
    );
    let mut bad = input;
    bad.price_sen = 100_000;
    assert_eq!(
        build_menu_item(&bad, "mak-cik", &pool, None)
            .unwrap_err()
            .code,
        ErrorCode::ValidationFailed
    );
}

/// FR05, FR17 (settings; no test case ID yet)
#[test]
fn fr05_fr17_settings_rules() {
    assert!(validate_platform_settings(&PlatformSettingsInput::default()).is_ok());
    assert!(
        validate_platform_settings(&PlatformSettingsInput {
            service_fee_sen: Some(1_000),
            travel_minutes: Some(120),
        })
        .is_ok()
    );
    let err = validate_platform_settings(&PlatformSettingsInput {
        service_fee_sen: Some(1_001),
        travel_minutes: Some(0),
    })
    .unwrap_err();
    assert_eq!(err.field_errors.len(), 2);

    assert!(
        validate_stall_settings(&StallSettingsInput {
            opening_hours: Some(daily("07:00", "22:00")),
            prep_minutes: Some(1),
            paused: Some(true),
        })
        .is_ok()
    );
    let err = validate_stall_settings(&StallSettingsInput {
        opening_hours: Some(vec![OpeningPeriod {
            day: Weekday::Fri,
            open: "25:00".into(),
            close: "02:00".into(),
        }]),
        prep_minutes: Some(121),
        paused: None,
    })
    .unwrap_err();
    let fields: Vec<_> = err.field_errors.iter().map(|f| f.field.as_str()).collect();
    assert_eq!(fields, ["opening_hours[0].open", "prep_minutes"]);
}

/// UT-AUTH-03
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
    let k = staff(ActorRole::Kitchen, "mak-cik");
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

/// FR21 (first run; no test case ID yet)
#[test]
fn fr21_first_run_rules() {
    let input = RegisterInput {
        name: "Admin".into(),
        email: "admin@example.com".into(),
        password: "a-long-password".into(),
    };
    assert!(validate_centre_setup(&input, false).is_ok());
    assert_eq!(
        validate_centre_setup(&input, true).unwrap_err().code,
        ErrorCode::Forbidden
    );
    let weak = RegisterInput {
        password: "short".into(),
        ..input
    };
    assert_eq!(
        validate_centre_setup(&weak, false).unwrap_err().code,
        ErrorCode::ValidationFailed
    );

    assert!(can_load_sample(false, false).is_ok());
    assert_eq!(
        can_load_sample(true, false).unwrap_err().code,
        ErrorCode::Forbidden
    );
    assert_eq!(
        can_load_sample(false, true).unwrap_err().code,
        ErrorCode::Forbidden
    );

    let anon = Actor {
        account_id: None,
        role: ActorRole::Anonymous,
        stall_id: None,
    };
    assert!(authorize(&anon, CoreAction::SetUpCentre, &Resource::default()).is_ok());
    let customer = Actor {
        account_id: Some("c".into()),
        role: ActorRole::Customer,
        stall_id: None,
    };
    assert!(authorize(&customer, CoreAction::SetUpCentre, &Resource::default()).is_err());

    let admin = Actor {
        account_id: Some("admin".into()),
        role: ActorRole::Admin,
        stall_id: None,
    };
    assert!(can_remove_sample(&admin, true).is_ok());
    assert_eq!(
        can_remove_sample(&admin, false).unwrap_err().code,
        ErrorCode::Forbidden
    );
    assert_eq!(
        can_remove_sample(&customer, true).unwrap_err().code,
        ErrorCode::Forbidden
    );
    assert_eq!(
        can_remove_sample(&anon, true).unwrap_err().code,
        ErrorCode::Forbidden
    );
}

/// FR18, FR20 (temporary passwords; no test case ID yet)
#[test]
fn fr18_password_change_rules() {
    assert!(validate_password_change("brand-new-pass", false).is_ok());
    let short = validate_password_change("short", false).unwrap_err();
    assert_eq!(
        short.field_errors[0].message,
        "must be at least 8 characters"
    );
    let same = validate_password_change("same-as-before", true).unwrap_err();
    assert_eq!(same.code, ErrorCode::ValidationFailed);
    assert!(same.field_errors[0].message.contains("different"));
}
