//! Menus: sections, items and the option groups a customer chooses from
//! (FR03).

use serde::{Deserialize, Serialize};

use crate::{catalogue::Stall, money::Sen, time::Timestamp};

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
