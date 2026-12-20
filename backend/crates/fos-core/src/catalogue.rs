//! Hawker stalls: opening hours, cards, ranking and search
//! (FR02, FR03, FR07, FR17, FR18).

use std::cmp::Ordering;

use serde::{Deserialize, Serialize};

use crate::{
    error::{EngineError, EngineResult, FieldError},
    menu::{DietaryTag, Menu, MenuItem},
    money::Sen,
    settings::PlatformSettings,
    time::Timestamp,
};

/// Days of the week, as `mon` ... `sun`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Weekday {
    Mon,
    Tue,
    Wed,
    Thu,
    Fri,
    Sat,
    Sun,
}

impl Weekday {
    const fn index(self) -> i64 {
        self as i64
    }
}

/// One opening window in local Malaysian time, `"HH:MM"`. A window whose
/// close is earlier than its open runs past midnight (a supper stall open
/// 18:00 to 02:00). Equal open and close means open all day. `"24:00"` is
/// accepted as a close.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OpeningPeriod {
    pub day: Weekday,
    pub open: String,
    pub close: String,
}

/// Whether a stall takes orders now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", from = "OpenStateWire")]
pub enum OpenState {
    Open { closes_at: Timestamp },
    Closed { opens_at: Option<Timestamp> },
    Paused,
}

/// The flat shape `OpenState` is read from. Reading through a plain struct
/// instead of serde's tagged-enum buffering keeps the WebAssembly build small.
#[derive(Deserialize)]
struct OpenStateWire {
    kind: OpenKind,
    #[serde(default)]
    closes_at: Option<Timestamp>,
    #[serde(default)]
    opens_at: Option<Timestamp>,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum OpenKind {
    Open,
    Closed,
    Paused,
}

impl From<OpenStateWire> for OpenState {
    fn from(wire: OpenStateWire) -> Self {
        match (wire.kind, wire.closes_at) {
            (OpenKind::Open, Some(closes_at)) => Self::Open { closes_at },
            // An open state without a closing time can't be trusted; treat it as closed.
            (OpenKind::Open | OpenKind::Closed, _) => Self::Closed {
                opens_at: wire.opens_at,
            },
            (OpenKind::Paused, _) => Self::Paused,
        }
    }
}

impl OpenState {
    #[must_use]
    pub const fn is_open(&self) -> bool {
        matches!(self, Self::Open { .. })
    }
}

/// What a stall card shows (FR02).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StallSummary {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub cuisine: String,
    pub image_url: Option<String>,
    /// Average rating x 100 (437 = 4.37); `None` when unrated.
    pub rating_avg_x100: Option<u32>,
    pub rating_count: u32,
    /// Sum of all stars given, so the average stays exact.
    #[serde(default)]
    pub rating_total: u32,
    pub delivery_fee_sen: Sen,
    /// Preparation time plus the centre's travel time (FR02, FR05).
    pub eta_minutes: u32,
    pub open_state: OpenState,
    #[serde(default)]
    pub dietary_tags: Vec<DietaryTag>,
}

/// A stall with its settings. On the wire its summary fields sit at the top
/// level, as `Stall extends StallSummary` in the contract.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "StallWire")]
pub struct Stall {
    #[serde(flatten)]
    pub summary: StallSummary,
    pub prep_minutes: u32,
    #[serde(default)]
    pub opening_hours: Vec<OpeningPeriod>,
    #[serde(default)]
    pub paused: bool,
    #[serde(default)]
    pub suspended: bool,
}

/// The flat shape a `Stall` is read from. Reading through a plain struct
/// instead of `#[serde(flatten)]` avoids serde's buffering and keeps the
/// WebAssembly build small.
#[derive(Deserialize)]
struct StallWire {
    id: String,
    name: String,
    slug: String,
    cuisine: String,
    image_url: Option<String>,
    rating_avg_x100: Option<u32>,
    rating_count: u32,
    #[serde(default)]
    rating_total: u32,
    delivery_fee_sen: Sen,
    eta_minutes: u32,
    open_state: OpenState,
    #[serde(default)]
    dietary_tags: Vec<DietaryTag>,
    prep_minutes: u32,
    #[serde(default)]
    opening_hours: Vec<OpeningPeriod>,
    #[serde(default)]
    paused: bool,
    #[serde(default)]
    suspended: bool,
}

impl From<StallWire> for Stall {
    fn from(w: StallWire) -> Self {
        Self {
            summary: StallSummary {
                id: w.id,
                name: w.name,
                slug: w.slug,
                cuisine: w.cuisine,
                image_url: w.image_url,
                rating_avg_x100: w.rating_avg_x100,
                rating_count: w.rating_count,
                rating_total: w.rating_total,
                delivery_fee_sen: w.delivery_fee_sen,
                eta_minutes: w.eta_minutes,
                open_state: w.open_state,
                dietary_tags: w.dietary_tags,
            },
            prep_minutes: w.prep_minutes,
            opening_hours: w.opening_hours,
            paused: w.paused,
            suspended: w.suspended,
        }
    }
}

const WEEK: i64 = 7 * 1440;

fn parse_hhmm(text: &str, allow_24: bool) -> Option<i64> {
    let (h, m) = text.split_once(':')?;
    if h.len() != 2 || m.len() != 2 {
        return None;
    }
    let (h, m): (i64, i64) = (h.parse().ok()?, m.parse().ok()?);
    let minutes = h * 60 + m;
    let ok = m < 60 && (h < 24 || (allow_24 && minutes == 1440));
    ok.then_some(minutes)
}

/// Checks a stall owner's opening hours (FR17).
pub fn validate_opening_hours(periods: &[OpeningPeriod]) -> EngineResult<()> {
    let mut errors = Vec::new();
    for (i, p) in periods.iter().enumerate() {
        if parse_hhmm(&p.open, false).is_none() {
            errors.push(FieldError::new(
                format!("opening_hours[{i}].open"),
                "use HH:MM, 00:00 to 23:59",
            ));
        }
        if parse_hhmm(&p.close, true).is_none() {
            errors.push(FieldError::new(
                format!("opening_hours[{i}].close"),
                "use HH:MM, 00:00 to 24:00",
            ));
        }
    }
    EngineError::check_fields(errors, "Check the opening hours.")
}

/// Opening windows as `[start, end)` minutes from Monday 00:00, with copies a
/// week either side so windows that wrap past Sunday night still match.
fn windows(periods: &[OpeningPeriod]) -> Vec<(i64, i64)> {
    let mut out = Vec::new();
    for p in periods {
        let (Some(open), Some(close)) = (parse_hhmm(&p.open, false), parse_hhmm(&p.close, true))
        else {
            continue; // invalid entries never open a stall
        };
        let start = p.day.index() * 1440 + open;
        let length = match close.cmp(&open) {
            Ordering::Greater => close - open,
            Ordering::Less => close + 1440 - open,
            Ordering::Equal => 1440,
        };
        for shift in [-WEEK, 0, WEEK] {
            out.push((start + shift, start + length + shift));
        }
    }
    out.sort_unstable();
    out
}

/// Open, closed or paused at `now` (FR02, FR17). Suspended stalls read as
/// closed with no opening time (FR18).
#[must_use]
pub fn open_state(stall: &Stall, now: Timestamp) -> OpenState {
    if stall.suspended {
        return OpenState::Closed { opens_at: None };
    }
    if stall.paused {
        return OpenState::Paused;
    }
    let (weekday, minute) = now.myt_week_position();
    let position = i64::from(weekday) * 1440 + minute;
    let start_of_minute = Timestamp::from_millis(now.millis().div_euclid(60_000) * 60_000);
    let at = |week_minute: i64| start_of_minute.plus_minutes(week_minute - position);
    let all = windows(&stall.opening_hours);

    if all.iter().any(|&(s, e)| s <= position && position < e) {
        // Follow back-to-back windows (e.g. 10:00-24:00 then 00:00-02:00).
        let mut end = position;
        loop {
            let next = all
                .iter()
                .filter(|&&(s, e)| s <= end && end < e)
                .map(|&(_, e)| e)
                .max();
            match next {
                Some(e) if e > end && e - position <= WEEK => end = e,
                _ => break,
            }
        }
        return OpenState::Open { closes_at: at(end) };
    }
    let opens = all.iter().map(|&(s, _)| s).filter(|&s| s > position).min();
    OpenState::Closed {
        opens_at: opens.map(at),
    }
}

/// The base letter of an accented Latin letter (`é` -> `e`), or the letter
/// itself. Covers Latin-1 and Latin Extended-A, which is what stall and dish
/// names in Malaysia use; a small table keeps the WebAssembly build light.
fn base_letter(c: char) -> char {
    match c {
        'à'..='å' | 'ā' | 'ă' | 'ą' => 'a',
        'ç' | 'ć' | 'ĉ' | 'ċ' | 'č' => 'c',
        'ď' | 'đ' => 'd',
        'è'..='ë' | 'ē' | 'ĕ' | 'ė' | 'ę' | 'ě' => 'e',
        'ĝ' | 'ğ' | 'ġ' | 'ģ' => 'g',
        'ĥ' | 'ħ' => 'h',
        'ì'..='ï' | 'ĩ' | 'ī' | 'ĭ' | 'į' | 'ı' => 'i',
        'ĵ' => 'j',
        'ķ' => 'k',
        'ĺ' | 'ļ' | 'ľ' | 'ŀ' | 'ł' => 'l',
        'ñ' | 'ń' | 'ņ' | 'ň' => 'n',
        'ò'..='ö' | 'ø' | 'ō' | 'ŏ' | 'ő' => 'o',
        'ŕ' | 'ŗ' | 'ř' => 'r',
        'ś' | 'ŝ' | 'ş' | 'š' => 's',
        'ţ' | 'ť' | 'ŧ' => 't',
        'ù'..='ü' | 'ũ' | 'ū' | 'ŭ' | 'ů' | 'ű' | 'ų' => 'u',
        'ŵ' => 'w',
        'ý' | 'ÿ' | 'ŷ' => 'y',
        'ź' | 'ż' | 'ž' => 'z',
        other => other,
    }
}

/// Fold text for matching: lowercase and without accents ("Café" -> "cafe").
/// Combining accent marks (text typed in decomposed form) are dropped too.
#[must_use]
pub fn fold(text: &str) -> String {
    text.chars()
        .flat_map(char::to_lowercase)
        .filter(|c| !('\u{0300}'..='\u{036f}').contains(c))
        .map(base_letter)
        .collect()
}

/// The average rating x 100 from a total and a count, rounded half up
/// (FR02, FR19). `None` when there are no ratings.
#[must_use]
pub fn rating_avg_x100(total: u32, count: u32) -> Option<u32> {
    if count == 0 {
        return None;
    }
    let avg = (u64::from(total) * 100 * 2 + u64::from(count)) / (u64::from(count) * 2);
    u32::try_from(avg).ok()
}

/// Builds a stall's card: open state now, ETA from preparation plus travel
/// time, and the diet tags of its available items (FR02, FR05, FR07).
#[must_use]
pub fn stall_summary(
    stall: &Stall,
    items: &[MenuItem],
    settings: &PlatformSettings,
    now: Timestamp,
) -> StallSummary {
    let mut summary = stall.summary.clone();
    summary.open_state = open_state(stall, now);
    summary.eta_minutes = stall.prep_minutes.saturating_add(settings.travel_minutes);
    summary.rating_avg_x100 = rating_avg_x100(summary.rating_total, summary.rating_count);
    let mut tags: Vec<_> = items
        .iter()
        .filter(|i| i.available)
        .flat_map(|i| i.tags.iter().copied())
        .collect();
    tags.sort_unstable();
    tags.dedup();
    summary.dietary_tags = tags;
    summary
}

fn rating_order(a: &StallSummary, b: &StallSummary) -> Ordering {
    // Unrated sorts after every rated stall. Rated stalls compare their exact
    // averages, total_b / count_b against total_a / count_a, by cross
    // multiplying, so two averages that round to the same hundredth still
    // rank apart. The rounded value is only for display.
    let rated = |s: &StallSummary| s.rating_count > 0;
    rated(b)
        .cmp(&rated(a))
        .then_with(|| {
            if rated(a) && rated(b) {
                let lhs = u64::from(b.rating_total) * u64::from(a.rating_count);
                let rhs = u64::from(a.rating_total) * u64::from(b.rating_count);
                lhs.cmp(&rhs)
            } else {
                Ordering::Equal
            }
        })
        .then_with(|| b.rating_count.cmp(&a.rating_count))
        .then_with(|| fold(&a.name).cmp(&fold(&b.name)))
        .then_with(|| a.name.cmp(&b.name))
        .then_with(|| a.id.cmp(&b.id))
}

/// Orders stall cards: open first, then closed and paused; within each,
/// rating average high to low, then rating count high to low, then name A to
/// Z (FR02). Build the cards with [`stall_summary`] first so open states are
/// current.
#[must_use]
pub fn rank_stalls(mut summaries: Vec<StallSummary>) -> Vec<StallSummary> {
    summaries.sort_by(|a, b| {
        b.open_state
            .is_open()
            .cmp(&a.open_state.is_open())
            .then_with(|| rating_order(a, b))
    });
    summaries
}

/// Whether customers may see this stall: not suspended and at least one item
/// can be ordered (FR18).
#[must_use]
pub fn visible_to_customers(stall: &Stall, menu: &Menu) -> bool {
    !stall.suspended && menu.has_available_item()
}

/// Search text and filters (FR07). Empty fields filter nothing.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct CatalogueQuery {
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub cuisines: Option<Vec<String>>,
    #[serde(default)]
    pub dietary: Option<Vec<DietaryTag>>,
}

/// Keeps the stalls that match, in the order given, so a ranked list stays
/// ranked (FR07).
///
/// A stall matches when one of its fields holds every word of the text, case
/// and accent insensitive. The fields are the stall's name, its cuisine and
/// the name of each available dish (menus are matched by stall id). Words
/// spread over different fields don't count, so "nasi lemak" doesn't match a
/// stall that sells only nasi goreng and kuih lemak. The cuisine filter keeps stalls whose
/// cuisine is any of those chosen; the diet filter keeps stalls whose
/// `dietary_tags` include every tag chosen.
#[must_use]
pub fn search_catalogue(
    summaries: Vec<StallSummary>,
    menus: &[Menu],
    query: &CatalogueQuery,
) -> Vec<StallSummary> {
    let words: Vec<String> = query
        .text
        .as_deref()
        .map(|t| fold(t).split_whitespace().map(str::to_owned).collect())
        .unwrap_or_default();
    let cuisines: Vec<String> = query
        .cuisines
        .iter()
        .flatten()
        .map(|c| fold(c.trim()))
        .collect();
    let dietary = query.dietary.as_deref().unwrap_or_default();

    summaries
        .into_iter()
        .filter(|s| {
            if !cuisines.is_empty() && !cuisines.contains(&fold(s.cuisine.trim())) {
                return false;
            }
            if !dietary.iter().all(|t| s.dietary_tags.contains(t)) {
                return false;
            }
            if words.is_empty() {
                return true;
            }
            let holds_every_word = |field: &str| {
                let field = fold(field);
                words.iter().all(|w| field.contains(w.as_str()))
            };
            holds_every_word(&s.name)
                || holds_every_word(&s.cuisine)
                || menus
                    .iter()
                    .find(|m| m.stall.summary.id == s.id)
                    .is_some_and(|menu| {
                        menu.items()
                            .filter(|i| i.available)
                            .any(|i| holds_every_word(&i.name))
                    })
        })
        .collect()
}
