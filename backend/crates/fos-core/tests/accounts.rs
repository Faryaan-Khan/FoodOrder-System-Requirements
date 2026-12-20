//! Account and address rules (FR01, FR11) and settings (FR05, FR16, FR17).

mod common;
use common::*;
use fos_core::{
    ErrorCode,
    auth::{
        AddressInput, RegisterInput, email_looks_valid, next_default_address, validate_address,
        validate_registration,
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
        ..good
    };
    assert_eq!(
        validate_registration(&long).unwrap_err().field_errors[0].field,
        "name"
    );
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
