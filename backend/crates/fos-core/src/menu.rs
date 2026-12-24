//! Menus: sections, items and the option groups a customer chooses from
//! (FR03, FR13, FR16).

use serde::{Deserialize, Serialize};

use crate::{
    catalogue::Stall,
    error::{EngineError, EngineResult, ErrorCode, FieldError},
    money::Sen,
    time::Timestamp,
};

/// Diet labels shown on dishes and used by the filters (FR03, FR07).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DietaryTag {
    Halal,
    Vegetarian,
    Vegan,
    Spicy,
    ContainsNuts,
    ContainsSeafood,
}

/// One choice inside a group, such as "Extra sambal".
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OptionChoice {
    pub id: String,
    pub name: String,
    pub price_delta_sen: Sen,
}

/// A choice the customer makes for an item, such as spice level (pick exactly
/// one) or add-ons (pick up to three). `min_select` 0 makes it optional.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OptionGroup {
    pub id: String,
    pub name: String,
    pub min_select: u32,
    pub max_select: u32,
    pub choices: Vec<OptionChoice>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MenuItem {
    pub id: String,
    pub stall_id: String,
    pub section_id: String,
    pub name: String,
    pub description: Option<String>,
    pub price_sen: Sen,
    pub image_url: Option<String>,
    #[serde(default)]
    pub tags: Vec<DietaryTag>,
    pub available: bool,
    #[serde(default)]
    pub option_groups: Vec<OptionGroup>,
    #[serde(default)]
    pub sort_order: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MenuSection {
    pub id: String,
    pub stall_id: String,
    pub name: String,
    #[serde(default)]
    pub sort_order: i32,
    pub items: Vec<MenuItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Menu {
    pub stall: Stall,
    pub sections: Vec<MenuSection>,
    pub updated_at: Timestamp,
}

impl Menu {
    pub fn items(&self) -> impl Iterator<Item = &MenuItem> {
        self.sections.iter().flat_map(|s| s.items.iter())
    }

    #[must_use]
    pub fn item(&self, item_id: &str) -> Option<&MenuItem> {
        self.items().find(|i| i.id == item_id)
    }

    /// Whether any item can be ordered; a stall without one is hidden (FR18).
    #[must_use]
    pub fn has_available_item(&self) -> bool {
        self.items().any(|i| i.available)
    }
}

fn violated(group: Option<&OptionGroup>, message: String) -> EngineError {
    let field = group.map_or_else(
        || "option_ids".to_owned(),
        |g| format!("option_groups.{}", g.id),
    );
    EngineError::new(ErrorCode::OptionRulesViolated, message.clone())
        .with_fields(vec![FieldError::new(field, message)])
}

/// Checks a customer's option choices against every group of the item
/// (FR13). The error is `option_rules_violated` and its field names the group
/// (`option_groups.<group id>`) so the view can point at it.
pub fn validate_option_selection(item: &MenuItem, option_ids: &[String]) -> EngineResult<()> {
    let mut seen = std::collections::HashSet::new();
    for id in option_ids {
        let group = item
            .option_groups
            .iter()
            .find(|g| g.choices.iter().any(|c| &c.id == id));
        let Some(group) = group else {
            return Err(violated(
                item.option_groups.first(),
                format!("That choice isn't offered for {}.", item.name),
            ));
        };
        if !seen.insert(id.as_str()) {
            return Err(violated(
                Some(group),
                format!("{} is chosen twice.", choice_name(group, id)),
            ));
        }
    }
    for group in &item.option_groups {
        let count = u32::try_from(
            group
                .choices
                .iter()
                .filter(|c| seen.contains(c.id.as_str()))
                .count(),
        )
        .unwrap_or(u32::MAX);
        if count < group.min_select {
            let message = if group.min_select == group.max_select {
                format!("Choose {} for {}.", group.min_select, group.name)
            } else {
                format!("Choose at least {} for {}.", group.min_select, group.name)
            };
            return Err(violated(Some(group), message));
        }
        if count > group.max_select {
            return Err(violated(
                Some(group),
                format!("Choose at most {} for {}.", group.max_select, group.name),
            ));
        }
    }
    Ok(())
}

fn choice_name<'a>(group: &'a OptionGroup, id: &str) -> &'a str {
    group
        .choices
        .iter()
        .find(|c| c.id == id)
        .map_or("That choice", |c| c.name.as_str())
}

/// The chosen choices in menu order (group order, then choice order).
pub(crate) fn chosen<'a>(item: &'a MenuItem, option_ids: &[String]) -> Vec<&'a OptionChoice> {
    item.option_groups
        .iter()
        .flat_map(|g| g.choices.iter())
        .filter(|c| option_ids.contains(&c.id))
        .collect()
}

/// Most units of one line (FR04).
pub const MAX_QUANTITY: u32 = 20;

pub(crate) fn check_quantity(quantity: u32) -> EngineResult<()> {
    if (1..=MAX_QUANTITY).contains(&quantity) {
        Ok(())
    } else {
        Err(EngineError::new(
            ErrorCode::QuantityOutOfRange,
            format!("Quantity must be between 1 and {MAX_QUANTITY}."),
        ))
    }
}

/// Unit price: base price plus the chosen price changes, in sen (FR13).
pub(crate) fn unit_price(item: &MenuItem, option_ids: &[String]) -> EngineResult<Sen> {
    let deltas = Sen::sum(chosen(item, option_ids).iter().map(|c| c.price_delta_sen));
    deltas
        .and_then(|d| item.price_sen.checked_add(d))
        .map_err(|_| EngineError::new(ErrorCode::ValidationFailed, "The price is too large."))
}

/// Line total for `quantity` of `item` with these choices (FR13). Fails if
/// the choices break a group's rules or the quantity is outside 1 to 20.
pub fn price_line(item: &MenuItem, option_ids: &[String], quantity: u32) -> EngineResult<Sen> {
    check_quantity(quantity)?;
    validate_option_selection(item, option_ids)?;
    unit_price(item, option_ids)?
        .checked_mul(quantity)
        .map_err(|_| EngineError::new(ErrorCode::ValidationFailed, "The price is too large."))
}
