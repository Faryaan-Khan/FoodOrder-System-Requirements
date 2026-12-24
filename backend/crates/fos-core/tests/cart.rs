//! The cart: adding (UT-CORE-02, FR04), editing (UT-CORE-03, FR08), options
//! and line prices (UT-CORE-10, FR13) and stored-cart recovery (NFR06).

mod common;
use common::*;
use fos_core::{
    ErrorCode, Sen,
    cart::{
        Cart, cart_add, cart_clear, cart_remove, cart_set_note, cart_set_quantity, sanitize_cart,
    },
    menu::{price_line, validate_option_selection},
};
use serde_json::json;

fn ids(v: &[&str]) -> Vec<String> {
    v.iter().map(|s| (*s).to_owned()).collect()
}

/// UT-CORE-02
#[test]
fn ut_core_02_same_item_and_options_merge_into_one_line() {
    let menu = mak_cik_menu();
    let cart = cart_add(
        &Cart::empty(noon()),
        &menu,
        &add("nasi-lemak", &["egg", "pedas"], 2),
        "l1",
        noon(),
    )
    .unwrap();
    // Options in another order still match.
    let cart = cart_add(
        &cart,
        &menu,
        &add("nasi-lemak", &["pedas", "egg"], 3),
        "l2",
        noon(),
    )
    .unwrap();
    assert_eq!(cart.lines.len(), 1);
    assert_eq!(cart.lines[0].line_id, "l1");
    assert_eq!(cart.lines[0].quantity, 5);
    assert_eq!(cart.lines[0].option_ids, ["egg", "pedas"]);
    assert_eq!(cart.stall_id.as_deref(), Some("mak-cik"));
    // Different options make a separate line.
    let cart = cart_add(&cart, &menu, &add("nasi-lemak", &["mild"], 1), "l3", noon()).unwrap();
    assert_eq!(cart.lines.len(), 2);
}

/// UT-CORE-02
#[test]
fn ut_core_02_quantity_limits_and_merged_overflow_leave_cart_unchanged() {
    let menu = mak_cik_menu();
    for bad in [0, 21] {
        let err = cart_add(
            &Cart::empty(noon()),
            &menu,
            &add("teh-tarik", &[], bad),
            "l1",
            noon(),
        )
        .unwrap_err();
        assert_eq!(err.code, ErrorCode::QuantityOutOfRange);
    }
    let cart = cart_add(
        &Cart::empty(noon()),
        &menu,
        &add("teh-tarik", &[], 15),
        "l1",
        noon(),
    )
    .unwrap();
    let err = cart_add(&cart, &menu, &add("teh-tarik", &[], 6), "l2", noon()).unwrap_err();
    assert_eq!(err.code, ErrorCode::QuantityOutOfRange);
    let ok = cart_add(&cart, &menu, &add("teh-tarik", &[], 5), "l2", noon()).unwrap();
    assert_eq!(ok.lines[0].quantity, 20);
}

/// UT-CORE-02
#[test]
fn ut_core_02_second_stall_needs_confirmation() {
    let cart = full_cart();
    let ah = ah_seng_menu();
    let err = cart_add(&cart, &ah, &add("ckt", &[], 1), "l9", noon()).unwrap_err();
    assert_eq!(err.code, ErrorCode::CartOtherStall);
    let mut replace = add("ckt", &[], 1);
    replace.replace_other_stall = true;
    let replaced = cart_add(&cart, &ah, &replace, "l9", noon()).unwrap();
    assert_eq!(replaced.stall_id.as_deref(), Some("ah-seng"));
    assert_eq!(replaced.lines.len(), 1);
}

/// UT-CORE-02
#[test]
fn ut_core_02_unavailable_closed_unknown_and_suspended() {
    let menu = mak_cik_menu();
    let empty = Cart::empty(noon());
    assert_eq!(
        cart_add(&empty, &menu, &add("roti", &[], 1), "l", noon())
            .unwrap_err()
            .code,
        ErrorCode::ItemUnavailable
    );
    assert_eq!(
        cart_add(&empty, &menu, &add("satay", &[], 1), "l", noon())
            .unwrap_err()
            .code,
        ErrorCode::NotFound
    );
    let night = ts("2026-12-20T15:00:00Z"); // 23:00 local
    assert_eq!(
        cart_add(&empty, &menu, &add("teh-tarik", &[], 1), "l", night)
            .unwrap_err()
            .code,
        ErrorCode::StallClosed
    );
    let mut suspended = menu.clone();
    suspended.stall.suspended = true;
    assert_eq!(
        cart_add(&empty, &suspended, &add("teh-tarik", &[], 1), "l", noon())
            .unwrap_err()
            .code,
        ErrorCode::ItemUnavailable
    );
    // The host must supply a usable id for a new line.
    assert_eq!(
        cart_add(&empty, &menu, &add("teh-tarik", &[], 1), " ", noon())
            .unwrap_err()
            .code,
        ErrorCode::Internal
    );
}

/// UT-CORE-03
#[test]
fn ut_core_03_edit_quantity_note_remove_and_clear() {
    let cart = full_cart();
    let later = noon().plus_minutes(1);
    let cart = cart_set_quantity(&cart, "l2", 4, later).unwrap();
    assert_eq!(cart.lines[1].quantity, 4);
    assert_eq!(cart.updated_at, later);
    assert_eq!(
        cart_set_quantity(&cart, "l2", 21, later).unwrap_err().code,
        ErrorCode::QuantityOutOfRange
    );
    assert_eq!(
        cart_set_quantity(&cart, "nope", 1, later).unwrap_err().code,
        ErrorCode::NotFound
    );

    let cart = cart_set_note(&cart, "l1", Some("  less rice  "), later).unwrap();
    assert_eq!(cart.lines[0].note.as_deref(), Some("less rice"));
    let long = "a".repeat(141);
    assert_eq!(
        cart_set_note(&cart, "l1", Some(&long), later)
            .unwrap_err()
            .code,
        ErrorCode::ValidationFailed
    );
    assert!(cart_set_note(&cart, "l1", Some(&"a".repeat(140)), later).is_ok());
    let cart = cart_set_note(&cart, "l1", Some("   "), later).unwrap();
    assert_eq!(cart.lines[0].note, None);

    // Quantity 0 removes; removing the last line forgets the stall.
    let cart = cart_set_quantity(&cart, "l1", 0, later).unwrap();
    assert_eq!(cart.lines.len(), 1);
    let cart = cart_remove(&cart, "l2", later).unwrap();
    assert_eq!(cart.lines, Vec::new());
    assert_eq!(cart.stall_id, None);
    assert_eq!(cart_clear(later), Cart::empty(later));
}

/// UT-CORE-03
#[test]
fn ut_core_03_note_on_merge_replaces_only_when_given() {
    let menu = mak_cik_menu();
    let mut first = add("teh-tarik", &[], 1);
    first.note = Some("kurang manis".into());
    let cart = cart_add(&Cart::empty(noon()), &menu, &first, "l1", noon()).unwrap();
    let cart = cart_add(&cart, &menu, &add("teh-tarik", &[], 1), "l2", noon()).unwrap();
    assert_eq!(cart.lines[0].note.as_deref(), Some("kurang manis"));
    let mut second = add("teh-tarik", &[], 1);
    second.note = Some("ice".into());
    let cart = cart_add(&cart, &menu, &second, "l2", noon()).unwrap();
    assert_eq!(cart.lines[0].note.as_deref(), Some("ice"));
}

/// UT-CORE-10
#[test]
fn ut_core_10_option_groups_are_enforced() {
    let item = nasi_lemak();
    assert!(validate_option_selection(&item, &ids(&["mild"])).is_ok());
    assert!(validate_option_selection(&item, &ids(&["mild", "egg", "sambal"])).is_ok());

    let missing = validate_option_selection(&item, &[]).unwrap_err();
    assert_eq!(missing.code, ErrorCode::OptionRulesViolated);
    assert_eq!(missing.message, "Choose 1 for Spice level.");
    assert_eq!(missing.field_errors[0].field, "option_groups.spice");

    let too_many =
        validate_option_selection(&item, &ids(&["mild", "egg", "sambal", "rendang"])).unwrap_err();
    assert_eq!(too_many.message, "Choose at most 2 for Add-ons.");
    assert_eq!(too_many.field_errors[0].field, "option_groups.addons");

    let twice = validate_option_selection(&item, &ids(&["mild", "egg", "egg"])).unwrap_err();
    assert_eq!(twice.message, "Telur mata is chosen twice.");
    let foreign = validate_option_selection(&item, &ids(&["mild", "boba"])).unwrap_err();
    assert!(foreign.message.starts_with("That choice isn't offered"));

    let mut at_least = item.clone();
    at_least.option_groups[1].min_select = 1;
    let err = validate_option_selection(&at_least, &ids(&["mild"])).unwrap_err();
    assert_eq!(err.message, "Choose at least 1 for Add-ons.");

    let plain = item_without_groups();
    let err = validate_option_selection(&plain, &ids(&["x"])).unwrap_err();
    assert_eq!(err.field_errors[0].field, "option_ids");
}

fn item_without_groups() -> fos_core::menu::MenuItem {
    item("plain", "mak-cik", "Plain rice", Sen::rm(1, 0))
}

/// UT-CORE-10
#[test]
fn ut_core_10_line_price_is_base_plus_deltas_times_quantity() {
    let item = nasi_lemak();
    assert_eq!(
        price_line(&item, &ids(&["pedas"]), 1).unwrap(),
        Sen::rm(8, 50)
    );
    // (8.50 + 1.50 + 1.00) x 3 = 33.00
    assert_eq!(
        price_line(&item, &ids(&["sambal", "pedas", "egg"]), 3).unwrap(),
        Sen::rm(33, 0)
    );
    assert_eq!(
        price_line(&item, &ids(&["pedas"]), 0).unwrap_err().code,
        ErrorCode::QuantityOutOfRange
    );
    assert_eq!(
        price_line(&item, &[], 1).unwrap_err().code,
        ErrorCode::OptionRulesViolated
    );
}

/// NFR06, core side of UT-WEB-01
#[test]
fn nfr06_stored_cart_is_kept_when_valid_and_reset_when_not() {
    let cart = full_cart();
    let stored = serde_json::to_value(&cart).unwrap();
    assert_eq!(sanitize_cart(&stored, noon().plus_minutes(5)), cart);

    let later = noon().plus_minutes(5);
    let empty = Cart::empty(later);
    for bad in [
        json!("garbage"),
        json!({"stall_id": "s", "lines": [], "updated_at": "not a time"}),
        json!({"stall_id": "s", "updated_at": "2026-12-20T04:00:00Z", "lines": [
            {"line_id": "a", "item_id": "i", "option_ids": [], "quantity": 21, "note": null}]}),
        json!({"stall_id": "s", "updated_at": "2026-12-20T04:00:00Z", "lines": [
            {"line_id": "a", "item_id": "i", "option_ids": ["b", "a"], "quantity": 1, "note": null}]}),
        json!({"stall_id": "s", "updated_at": "2026-12-20T04:00:00Z", "lines": [
            {"line_id": "a", "item_id": "i", "option_ids": [], "quantity": 1, "note": null},
            {"line_id": "a", "item_id": "j", "option_ids": [], "quantity": 1, "note": null}]}),
        json!({"stall_id": null, "updated_at": "2026-12-20T04:00:00Z", "lines": [
            {"line_id": "a", "item_id": "i", "option_ids": [], "quantity": 1, "note": null}]}),
    ] {
        assert_eq!(sanitize_cart(&bad, later), empty, "{bad}");
    }
}
