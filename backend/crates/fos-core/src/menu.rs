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

/// Highest price a stall owner may set on an item: RM 999.99 (FR16).
pub const MAX_ITEM_PRICE: Sen = Sen::rm(999, 99);

/// What a stall owner submits to create or edit an item (FR16).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MenuItemInput {
    pub section_id: String,
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    pub price_sen: u64,
    #[serde(default)]
    pub image_url: Option<String>,
    #[serde(default)]
    pub tags: Vec<DietaryTag>,
    #[serde(default)]
    pub option_groups: Vec<OptionGroupInput>,
    #[serde(default)]
    pub sort_order: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OptionGroupInput {
    pub name: String,
    pub min_select: u32,
    pub max_select: u32,
    pub choices: Vec<ChoiceInput>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChoiceInput {
    pub name: String,
    pub price_delta_sen: u64,
}

fn check_text(errors: &mut Vec<FieldError>, field: &str, value: &str, max: usize) {
    let len = value.trim().chars().count();
    if len == 0 {
        errors.push(FieldError::new(field, "can't be empty"));
    } else if len > max {
        errors.push(FieldError::new(
            field,
            format!("must be at most {max} characters"),
        ));
    }
}

/// Checks an owner's item before it is saved (FR16): name and price in
/// range, and every option group satisfiable.
pub fn validate_menu_item(input: &MenuItemInput) -> EngineResult<()> {
    let mut errors = Vec::new();
    check_text(&mut errors, "name", &input.name, 80);
    if input.section_id.trim().is_empty() {
        errors.push(FieldError::new("section_id", "choose a section"));
    }
    if input
        .description
        .as_deref()
        .is_some_and(|d| d.chars().count() > 400)
    {
        errors.push(FieldError::new(
            "description",
            "must be at most 400 characters",
        ));
    }
    if input.price_sen > MAX_ITEM_PRICE.get() {
        errors.push(FieldError::new(
            "price_sen",
            format!("must be between RM 0.00 and {MAX_ITEM_PRICE}"),
        ));
    }
    for (g, group) in input.option_groups.iter().enumerate() {
        let at = |f: &str| format!("option_groups[{g}].{f}");
        check_text(&mut errors, &at("name"), &group.name, 60);
        let count = u32::try_from(group.choices.len()).unwrap_or(u32::MAX);
        if group.choices.is_empty() {
            errors.push(FieldError::new(at("choices"), "add at least one choice"));
        }
        if group.max_select == 0 {
            errors.push(FieldError::new(at("max_select"), "must be at least 1"));
        }
        if group.min_select > group.max_select {
            errors.push(FieldError::new(
                at("min_select"),
                "can't be more than max_select",
            ));
        } else if group.min_select > count {
            errors.push(FieldError::new(
                at("min_select"),
                "asks for more choices than the group has",
            ));
        }
        for (c, choice) in group.choices.iter().enumerate() {
            check_text(
                &mut errors,
                &at(&format!("choices[{c}].name")),
                &choice.name,
                60,
            );
            if choice.price_delta_sen > MAX_ITEM_PRICE.get() {
                errors.push(FieldError::new(
                    at(&format!("choices[{c}].price_delta_sen")),
                    format!("must be at most {MAX_ITEM_PRICE}"),
                ));
            }
        }
    }
    EngineError::check_fields(errors, "Check the item's details.")
}

/// How many new ids [`build_menu_item`] needs: one for the item, one per
/// group and one per choice.
#[must_use]
pub fn ids_needed_for_item(input: &MenuItemInput) -> usize {
    1 + input.option_groups.len()
        + input
            .option_groups
            .iter()
            .map(|g| g.choices.len())
            .sum::<usize>()
}

/// Builds the stored item from an owner's input (FR16). Ids are taken from
/// `id_pool` in order: the item, then each group followed by its choices.
/// Editing keeps the existing item's id and availability.
pub fn build_menu_item(
    input: &MenuItemInput,
    stall_id: &str,
    id_pool: &[String],
    existing: Option<&MenuItem>,
) -> EngineResult<MenuItem> {
    validate_menu_item(input)?;
    if id_pool.len() < ids_needed_for_item(input) || id_pool.iter().any(|id| id.trim().is_empty()) {
        return Err(EngineError::new(
            ErrorCode::Internal,
            "Something went wrong. Please try again.",
        ));
    }
    let mut ids = id_pool.iter().cloned();
    let fresh_id = ids.next().unwrap_or_default();
    let option_groups = input
        .option_groups
        .iter()
        .map(|g| OptionGroup {
            id: ids.next().unwrap_or_default(),
            name: g.name.trim().to_owned(),
            min_select: g.min_select,
            max_select: g.max_select,
            choices: g
                .choices
                .iter()
                .map(|c| OptionChoice {
                    id: ids.next().unwrap_or_default(),
                    name: c.name.trim().to_owned(),
                    price_delta_sen: Sen::new(c.price_delta_sen).unwrap_or(Sen::ZERO),
                })
                .collect(),
        })
        .collect();
    let mut tags = input.tags.clone();
    tags.sort_unstable();
    tags.dedup();
    Ok(MenuItem {
        id: existing.map_or(fresh_id, |e| e.id.clone()),
        stall_id: stall_id.to_owned(),
        section_id: input.section_id.clone(),
        name: input.name.trim().to_owned(),
        description: input
            .description
            .as_deref()
            .map(str::trim)
            .filter(|d| !d.is_empty())
            .map(str::to_owned),
        price_sen: Sen::new(input.price_sen).unwrap_or(Sen::ZERO),
        image_url: input.image_url.clone().filter(|u| !u.trim().is_empty()),
        tags,
        available: existing.is_none_or(|e| e.available),
        option_groups,
        sort_order: input
            .sort_order
            .or(existing.map(|e| e.sort_order))
            .unwrap_or(0),
    })
}
