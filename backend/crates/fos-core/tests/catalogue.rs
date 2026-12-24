//! Browsing stalls: ranking (UT-CORE-01, FR02), search (UT-CORE-07, FR07)
//! and opening hours (UT-CORE-12, FR17).

mod common;
use common::*;
use fos_core::{
    Sen,
    catalogue::{
        CatalogueQuery, OpenState, OpeningPeriod, Weekday, fold, open_state, rank_stalls,
        rating_avg_x100, search_catalogue, stall_summary, validate_opening_hours,
        visible_to_customers,
    },
    menu::{DietaryTag, Menu, MenuSection},
};

fn summary_with(
    id: &str,
    name: &str,
    total: u32,
    count: u32,
    open: bool,
) -> fos_core::catalogue::StallSummary {
    let mut s = stall(id, name, "Malay").summary;
    s.rating_total = total;
    s.rating_count = count;
    s.rating_avg_x100 = rating_avg_x100(total, count);
    s.open_state = if open {
        OpenState::Open { closes_at: noon() }
    } else {
        OpenState::Closed { opens_at: None }
    };
    s
}

/// UT-CORE-01
#[test]
fn ut_core_01_highest_rating_first_then_count_then_name() {
    let ranked = rank_stalls(vec![
        summary_with("a", "Zulu", 40, 10, true),  // 4.00, 10 ratings
        summary_with("b", "Bravo", 45, 10, true), // 4.50
        summary_with("c", "alpha", 8, 2, true),   // 4.00, 2 ratings
        summary_with("d", "Alpha", 8, 2, true),   // 4.00, 2 ratings, name tie
        summary_with("e", "Unrated", 0, 0, true),
        summary_with("f", "Closed best", 50, 10, false),
    ]);
    let ids: Vec<_> = ranked.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(ids, ["b", "a", "d", "c", "e", "f"]);
}

/// UT-CORE-01
#[test]
fn ut_core_01_exact_averages_rank_apart_even_when_they_round_the_same() {
    // 4.244 and 4.236 both show as 4.24, but 4.244 is higher.
    let lower = summary_with("lower", "Alpha", 4236, 1000, true);
    let higher = summary_with("higher", "Zulu", 4244, 1000, true);
    assert_eq!(lower.rating_avg_x100, higher.rating_avg_x100);
    let ranked = rank_stalls(vec![lower, higher]);
    let ids: Vec<_> = ranked.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(ids, ["higher", "lower"]);
}

/// UT-CORE-01
#[test]
fn ut_core_01_average_is_exact_and_rounded_half_up() {
    assert_eq!(rating_avg_x100(0, 0), None);
    assert_eq!(rating_avg_x100(13, 3), Some(433)); // 4.333
    assert_eq!(rating_avg_x100(29, 6), Some(483)); // 4.8333
    assert_eq!(rating_avg_x100(9, 2), Some(450));
    assert_eq!(rating_avg_x100(7, 8), Some(88)); // 0.875 -> 0.88
}

/// UT-CORE-01
#[test]
fn ut_core_01_summary_combines_eta_tags_and_open_state() {
    let menu = mak_cik_menu();
    let items: Vec<_> = menu.items().cloned().collect();
    let mut s = menu.stall.clone();
    s.summary.rating_total = 9;
    s.summary.rating_count = 2;
    let card = stall_summary(&s, &items, &settings(), noon());
    assert_eq!(card.eta_minutes, 10 + 15);
    assert_eq!(card.rating_avg_x100, Some(450));
    assert!(card.open_state.is_open());
    // Roti canai is sold out, so vegan is not offered.
    assert_eq!(
        card.dietary_tags,
        [DietaryTag::Halal, DietaryTag::Vegetarian, DietaryTag::Spicy]
    );
}

/// UT-CORE-07
#[test]
fn ut_core_07_text_matches_names_cuisines_and_dishes_without_accents() {
    let mut cafe = stall("cafe", "Café Sérendipity", "Western").summary;
    cafe.dietary_tags = vec![DietaryTag::Vegetarian];
    let mak = stall("mak-cik", "Mak Cik Nasi Lemak", "Malay").summary;
    let ah = stall("ah-seng", "Ah Seng Char Kway Teow", "Chinese").summary;
    let menus = [mak_cik_menu(), ah_seng_menu()];
    let all = vec![mak.clone(), ah.clone(), cafe.clone()];
    let q = |text: &str| CatalogueQuery {
        text: Some(text.into()),
        ..CatalogueQuery::default()
    };
    let names = |found: Vec<fos_core::catalogue::StallSummary>| {
        found.into_iter().map(|s| s.id).collect::<Vec<_>>()
    };

    assert_eq!(
        names(search_catalogue(all.clone(), &menus, &q("TEH TARIK"))),
        ["mak-cik"]
    );
    assert_eq!(
        names(search_catalogue(all.clone(), &menus, &q("cafe"))),
        ["cafe"]
    );
    assert_eq!(
        names(search_catalogue(all.clone(), &menus, &q("kway teow"))),
        ["ah-seng"]
    );
    // All the words have to be in one field: cuisine and name don't add up.
    assert_eq!(
        search_catalogue(all.clone(), &menus, &q("chinese kway")),
        Vec::new()
    );
    // Sold-out dishes don't count.
    assert_eq!(
        search_catalogue(all.clone(), &menus, &q("roti")),
        Vec::new()
    );
    // Blank text keeps everything, in the order given.
    assert_eq!(
        names(search_catalogue(all.clone(), &menus, &q("   "))),
        ["mak-cik", "ah-seng", "cafe"]
    );
}

/// UT-CORE-07
#[test]
fn ut_core_07_words_spread_over_two_dishes_do_not_match() {
    let warung = stall("warung", "Warung Pak Ali", "Malay");
    let warung_menu = Menu {
        stall: warung.clone(),
        sections: vec![MenuSection {
            id: "mains".into(),
            stall_id: "warung".into(),
            name: "Mains".into(),
            sort_order: 0,
            items: vec![
                item("goreng", "warung", "Nasi goreng", Sen::rm(7, 0)),
                item("kuih", "warung", "Kuih lemak", Sen::rm(1, 50)),
            ],
        }],
        updated_at: ts("2026-12-01T00:00:00Z"),
    };
    let mak = stall("mak-cik", "Mak Cik Nasi Lemak", "Malay").summary;
    let menus = [mak_cik_menu(), warung_menu];
    let query = CatalogueQuery {
        text: Some("nasi lemak".into()),
        ..CatalogueQuery::default()
    };
    let found = search_catalogue(vec![warung.summary, mak], &menus, &query);
    let ids: Vec<_> = found.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(ids, ["mak-cik"]);
}

/// UT-CORE-07
#[test]
fn ut_core_07_filters_combine() {
    let mut mak = stall("mak-cik", "Mak Cik", "Malay").summary;
    mak.dietary_tags = vec![DietaryTag::Halal, DietaryTag::Spicy];
    let mut warung = stall("warung", "Warung", "malay ").summary;
    warung.dietary_tags = vec![DietaryTag::Halal];
    let ah = stall("ah-seng", "Ah Seng", "Chinese").summary;
    let all = vec![mak, warung, ah];
    let query = CatalogueQuery {
        text: None,
        cuisines: Some(vec!["Malay".into()]),
        dietary: Some(vec![DietaryTag::Halal, DietaryTag::Spicy]),
    };
    let found = search_catalogue(all.clone(), &[], &query);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].id, "mak-cik");
    let cuisine_only = CatalogueQuery {
        cuisines: Some(vec!["MALAY".into()]),
        ..CatalogueQuery::default()
    };
    assert_eq!(search_catalogue(all, &[], &cuisine_only).len(), 2);
    assert_eq!(fold("Ñasi Lémak"), "nasi lemak");
    // Decomposed accents (e + combining acute) fold the same way.
    assert_eq!(fold("Cafe\u{301} ŁÓDŹ"), "cafe lodz");
}

/// UT-CORE-12
#[test]
fn ut_core_12_open_and_closing_time() {
    let s = stall("s", "Stall", "Malay");
    // Open 07:00 to 22:00 daily; at 12:00 it closes at 22:00 local (14:00Z).
    assert_eq!(
        open_state(&s, noon()),
        OpenState::Open {
            closes_at: ts("2026-12-20T14:00:00Z")
        }
    );
    // At 23:00 local it opens 07:00 the next day.
    assert_eq!(
        open_state(&s, ts("2026-12-20T15:00:00Z")),
        OpenState::Closed {
            opens_at: Some(ts("2026-12-20T23:00:00Z"))
        }
    );
}

/// UT-CORE-12
#[test]
fn ut_core_12_overnight_and_back_to_back_windows() {
    let mut supper = stall("s", "Supper", "Mamak");
    supper.opening_hours = vec![
        OpeningPeriod {
            day: Weekday::Sun,
            open: "18:00".into(),
            close: "24:00".into(),
        },
        OpeningPeriod {
            day: Weekday::Mon,
            open: "00:00".into(),
            close: "02:00".into(),
        },
    ];
    // Sunday 23:00 local: open until Monday 02:00 local (Sunday 18:00Z).
    assert_eq!(
        open_state(&supper, ts("2026-12-20T15:00:00Z")),
        OpenState::Open {
            closes_at: ts("2026-12-20T18:00:00Z")
        }
    );
    // A single overnight window behaves the same.
    supper.opening_hours = vec![OpeningPeriod {
        day: Weekday::Sun,
        open: "18:00".into(),
        close: "02:00".into(),
    }];
    assert!(open_state(&supper, ts("2026-12-20T17:30:00Z")).is_open());
    assert!(!open_state(&supper, ts("2026-12-20T18:00:00Z")).is_open());
    // Next opening wraps around to the following Sunday.
    assert_eq!(
        open_state(&supper, ts("2026-12-21T04:00:00Z")),
        OpenState::Closed {
            opens_at: Some(ts("2026-12-27T10:00:00Z"))
        }
    );
}

/// UT-CORE-12
#[test]
fn ut_core_12_all_day_paused_suspended_and_no_hours() {
    let mut s = stall("s", "Stall", "Malay");
    s.opening_hours = daily("00:00", "00:00");
    assert!(open_state(&s, noon()).is_open());
    s.paused = true;
    assert_eq!(open_state(&s, noon()), OpenState::Paused);
    s.suspended = true;
    assert_eq!(open_state(&s, noon()), OpenState::Closed { opens_at: None });
    let mut empty = stall("e", "Empty", "Malay");
    empty.opening_hours = vec![];
    assert_eq!(
        open_state(&empty, noon()),
        OpenState::Closed { opens_at: None }
    );
    // Bad entries never open a stall.
    empty.opening_hours = daily("7am", "10pm");
    assert!(!open_state(&empty, noon()).is_open());
}

/// UT-CORE-12
#[test]
fn ut_core_12_opening_hours_are_validated() {
    assert!(validate_opening_hours(&daily("07:00", "24:00")).is_ok());
    let err = validate_opening_hours(&[OpeningPeriod {
        day: Weekday::Mon,
        open: "24:00".into(),
        close: "7:00".into(),
    }])
    .unwrap_err();
    assert_eq!(err.field_errors.len(), 2);
    assert!(validate_opening_hours(&daily("07:60", "22:00")).is_err());
}

/// FR18 (no test case ID yet)
#[test]
fn suspended_or_empty_stalls_are_hidden() {
    let menu = mak_cik_menu();
    assert!(visible_to_customers(&menu.stall, &menu));
    let mut suspended = menu.stall.clone();
    suspended.suspended = true;
    assert!(!visible_to_customers(&suspended, &menu));
    let mut sold_out = menu.clone();
    for item in &mut sold_out.sections[0].items {
        item.available = false;
    }
    assert!(!visible_to_customers(&sold_out.stall, &sold_out));
}

/// UT-CORE-01, UT-CORE-12 (contract shapes)
#[test]
fn wire_format_matches_the_contract() {
    let menu = mak_cik_menu();
    let json = serde_json::to_value(&menu.stall).unwrap();
    // Stall flattens its summary.
    assert_eq!(json["id"], "mak-cik");
    assert_eq!(json["prep_minutes"], 10);
    assert_eq!(json["opening_hours"][0]["day"], "mon");
    assert_eq!(json["open_state"]["kind"], "closed");
    let back: fos_core::catalogue::Stall = serde_json::from_value(json).unwrap();
    assert_eq!(back, menu.stall);
    // Open states read back in every form, and an open state with no closing
    // time is treated as closed.
    for state in [
        OpenState::Open { closes_at: noon() },
        OpenState::Closed {
            opens_at: Some(noon()),
        },
        OpenState::Closed { opens_at: None },
        OpenState::Paused,
    ] {
        let text = serde_json::to_string(&state).unwrap();
        assert_eq!(serde_json::from_str::<OpenState>(&text).unwrap(), state);
    }
    assert_eq!(
        serde_json::from_str::<OpenState>(r#"{"kind":"open"}"#).unwrap(),
        OpenState::Closed { opens_at: None }
    );
}

/// UT-CORE-07 (FR07 fit: results within 100 ms for a catalogue of 200 stalls)
#[test]
fn ut_core_07_search_over_200_stalls_stays_under_100_ms() {
    const DISHES: [&str; 10] = [
        "Nasi lemak",
        "Nasi goreng kampung",
        "Mee goreng mamak",
        "Char kway teow",
        "Roti canai",
        "Teh tarik",
        "Kopi O ais",
        "Ayam penyet",
        "Laksa Penang",
        "Kuih lapis",
    ];
    const CUISINES: [&str; 5] = ["Malay", "Chinese", "Indian", "Western", "Thai"];
    let mut summaries = Vec::new();
    let mut menus = Vec::new();
    for n in 0..200 {
        let id = format!("stall-{n}");
        let stall = stall(
            &id,
            &format!("Gerai {n} Selera"),
            CUISINES[n % CUISINES.len()],
        );
        let items = (0..12)
            .map(|d| {
                let name = format!("{} {d}", DISHES[(n + d) % DISHES.len()]);
                item(&format!("{id}-{d}"), &id, &name, Sen::rm(6, 50))
            })
            .collect();
        summaries.push(stall.summary.clone());
        menus.push(Menu {
            stall,
            sections: vec![MenuSection {
                id: "mains".into(),
                stall_id: id.clone(),
                name: "Mains".into(),
                sort_order: 0,
                items,
            }],
            updated_at: ts("2026-12-01T00:00:00Z"),
        });
    }
    let queries = [
        CatalogueQuery {
            text: Some("nasi lemak".into()),
            ..CatalogueQuery::default()
        },
        CatalogueQuery {
            text: Some("CHAR KWAY".into()),
            ..CatalogueQuery::default()
        },
        CatalogueQuery {
            text: Some("teh".into()),
            cuisines: Some(vec!["Malay".into(), "Indian".into()]),
            ..CatalogueQuery::default()
        },
        CatalogueQuery {
            text: Some("no such dish anywhere".into()),
            ..CatalogueQuery::default()
        },
        CatalogueQuery::default(),
    ];

    // One search per keystroke: time each, then take the 95th percentile.
    let mut timings = Vec::new();
    for _ in 0..20 {
        for query in &queries {
            let started = std::time::Instant::now();
            let found = search_catalogue(summaries.clone(), &menus, query);
            timings.push(started.elapsed());
            assert!(found.len() <= 200);
        }
    }
    timings.sort();
    let p95 = timings[timings.len() * 95 / 100];
    // Debug builds are slower than the release build the app ships, so
    // passing here leaves the release build well inside the budget.
    assert!(
        p95 < std::time::Duration::from_millis(100),
        "p95 search time {p95:?} is over 100 ms"
    );
}
