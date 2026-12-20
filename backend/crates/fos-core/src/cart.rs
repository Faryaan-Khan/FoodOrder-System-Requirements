//! The device-local cart (FR04, FR08, FR13).
//!
//! Every function takes the current cart and returns a new one, or an error
//! with the cart left as it was.

use serde::{Deserialize, Serialize};

use crate::{
    catalogue::open_state,
    error::{EngineError, EngineResult, ErrorCode, FieldError},
    menu::{Menu, check_quantity, validate_option_selection},
    time::Timestamp,
};

/// Longest note on one line (FR08).
pub const MAX_NOTE: usize = 140;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CartLine {
    pub line_id: String,
    pub item_id: String,
    /// Sorted, so the same choices always compare equal (FR13).
    pub option_ids: Vec<String>,
    pub quantity: u32,
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cart {
    pub stall_id: Option<String>,
    pub lines: Vec<CartLine>,
    pub updated_at: Timestamp,
}

impl Cart {
    #[must_use]
    pub fn empty(now: Timestamp) -> Self {
        Self {
            stall_id: None,
            lines: Vec::new(),
            updated_at: now,
        }
    }

    fn touched(mut self, now: Timestamp) -> Self {
        if self.lines.is_empty() {
            self.stall_id = None;
        }
        self.updated_at = now;
        self
    }

    fn line_index(&self, line_id: &str) -> EngineResult<usize> {
        self.lines
            .iter()
            .position(|l| l.line_id == line_id)
            .ok_or_else(|| EngineError::not_found("cart line"))
    }
}

/// What the customer adds (FR04, FR13).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AddToCartInput {
    pub item_id: String,
    #[serde(default)]
    pub option_ids: Vec<String>,
    pub quantity: u32,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub replace_other_stall: bool,
}

/// Trims a note, treats blank as none and enforces the length limit.
fn clean_note(note: Option<&str>) -> EngineResult<Option<String>> {
    let Some(text) = note.map(str::trim).filter(|t| !t.is_empty()) else {
        return Ok(None);
    };
    if text.chars().count() > MAX_NOTE {
        return Err(EngineError::new(
            ErrorCode::ValidationFailed,
            format!("Notes can be up to {MAX_NOTE} characters."),
        )
        .with_fields(vec![FieldError::new(
            "note",
            format!("must be at most {MAX_NOTE} characters"),
        )]));
    }
    Ok(Some(text.to_owned()))
}

/// Adds an item (FR04, FR13).
///
/// The item must be available, its stall open and the choices must satisfy
/// every group. The same item with the same choices adds to the existing
/// line; if that would pass 20 the call fails with `quantity_out_of_range`
/// and the cart is unchanged. A cart holding another stall's items fails with
/// `cart_other_stall` unless `replace_other_stall` is set.
/// `new_line_id` is used only when a new line is created.
pub fn cart_add(
    cart: &Cart,
    menu: &Menu,
    input: &AddToCartInput,
    new_line_id: &str,
    now: Timestamp,
) -> EngineResult<Cart> {
    let stall = &menu.stall;
    let item = menu
        .item(&input.item_id)
        .ok_or_else(|| EngineError::not_found("menu item"))?;
    if stall.suspended || !item.available {
        return Err(EngineError::new(
            ErrorCode::ItemUnavailable,
            format!("{} isn't available right now.", item.name),
        ));
    }
    if !open_state(stall, now).is_open() {
        return Err(EngineError::new(
            ErrorCode::StallClosed,
            format!("{} isn't taking orders right now.", stall.summary.name),
        ));
    }
    validate_option_selection(item, &input.option_ids)?;
    check_quantity(input.quantity)?;
    let note = clean_note(input.note.as_deref())?;

    let mut next = cart.clone();
    let other = next
        .stall_id
        .as_deref()
        .is_some_and(|id| id != stall.summary.id)
        && !next.lines.is_empty();
    if other {
        if !input.replace_other_stall {
            return Err(EngineError::new(
                ErrorCode::CartOtherStall,
                "Your cart has items from another stall. Replace them?",
            ));
        }
        next.lines.clear();
    }
    next.stall_id = Some(stall.summary.id.clone());

    let mut option_ids = input.option_ids.clone();
    option_ids.sort_unstable();
    if let Some(line) = next
        .lines
        .iter_mut()
        .find(|l| l.item_id == item.id && l.option_ids == option_ids)
    {
        let merged = line.quantity.saturating_add(input.quantity);
        check_quantity(merged)?;
        line.quantity = merged;
        if note.is_some() {
            line.note = note;
        }
    } else {
        if new_line_id.trim().is_empty() || next.lines.iter().any(|l| l.line_id == new_line_id) {
            return Err(EngineError::new(
                ErrorCode::Internal,
                "Something went wrong. Please try again.",
            ));
        }
        next.lines.push(CartLine {
            line_id: new_line_id.to_owned(),
            item_id: item.id.clone(),
            option_ids,
            quantity: input.quantity,
            note,
        });
    }
    Ok(next.touched(now))
}

/// Sets a line's quantity; 0 removes the line (FR08).
pub fn cart_set_quantity(
    cart: &Cart,
    line_id: &str,
    quantity: u32,
    now: Timestamp,
) -> EngineResult<Cart> {
    let index = cart.line_index(line_id)?;
    let mut next = cart.clone();
    if quantity == 0 {
        next.lines.remove(index);
    } else {
        check_quantity(quantity)?;
        next.lines[index].quantity = quantity;
    }
    Ok(next.touched(now))
}

/// Sets or clears a line's note, up to 140 characters (FR08).
pub fn cart_set_note(
    cart: &Cart,
    line_id: &str,
    note: Option<&str>,
    now: Timestamp,
) -> EngineResult<Cart> {
    let index = cart.line_index(line_id)?;
    let mut next = cart.clone();
    next.lines[index].note = clean_note(note)?;
    Ok(next.touched(now))
}

/// Removes a line (FR08).
pub fn cart_remove(cart: &Cart, line_id: &str, now: Timestamp) -> EngineResult<Cart> {
    cart_set_quantity(cart, line_id, 0, now)
}

/// Empties the cart (FR08).
#[must_use]
pub fn cart_clear(now: Timestamp) -> Cart {
    Cart::empty(now)
}

/// Reads a cart from storage. Anything that does not parse or breaks a cart
/// rule becomes an empty cart instead of an error, so a corrupted record can
/// never lock the customer out (NFR06).
#[must_use]
pub fn sanitize_cart(raw: &serde_json::Value, now: Timestamp) -> Cart {
    sanitize_parsed_cart(serde_json::from_value::<Cart>(raw.clone()).ok(), now)
}

/// [`sanitize_cart`] for a cart already parsed by the caller (`None` when it
/// did not parse), so the WebAssembly build needs no JSON parser.
#[must_use]
pub fn sanitize_parsed_cart(cart: Option<Cart>, now: Timestamp) -> Cart {
    let Some(cart) = cart else {
        return Cart::empty(now);
    };
    let mut ids = std::collections::HashSet::new();
    let lines_ok = cart.lines.iter().all(|l| {
        ids.insert(l.line_id.as_str())
            && !l.line_id.is_empty()
            && !l.item_id.is_empty()
            && check_quantity(l.quantity).is_ok()
            && l.note
                .as_deref()
                .is_none_or(|n| n.chars().count() <= MAX_NOTE)
            && l.option_ids.windows(2).all(|w| w[0] < w[1])
    });
    let stall_ok = cart.lines.is_empty() || cart.stall_id.as_deref().is_some_and(|s| !s.is_empty());
    if lines_ok && stall_ok {
        let at = cart.updated_at;
        cart.touched(at)
    } else {
        Cart::empty(now)
    }
}
