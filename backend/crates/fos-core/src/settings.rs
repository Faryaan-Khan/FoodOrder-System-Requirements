//! Settings the administrator changes (FR05).

use serde::{Deserialize, Serialize};

use crate::{
    error::{EngineError, EngineResult, FieldError},
    money::Sen,
    time::Timestamp,
};

/// Platform-wide values set by the administrator.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlatformSettings {
    /// Flat fee per order (FR05). Default RM 0.50.
    pub service_fee_sen: Sen,
    /// Simulated travel time for the single delivery zone, in minutes. Default 15.
    pub travel_minutes: u32,
    pub updated_at: Timestamp,
}

impl PlatformSettings {
    pub const DEFAULT_SERVICE_FEE: Sen = Sen::rm(0, 50);
    pub const DEFAULT_TRAVEL_MINUTES: u32 = 15;

    #[must_use]
    pub const fn defaults(updated_at: Timestamp) -> Self {
        Self {
            service_fee_sen: Self::DEFAULT_SERVICE_FEE,
            travel_minutes: Self::DEFAULT_TRAVEL_MINUTES,
            updated_at,
        }
    }
}

/// A change to the platform settings; absent fields stay as they are.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct PlatformSettingsInput {
    #[serde(default)]
    pub service_fee_sen: Option<u64>,
    #[serde(default)]
    pub travel_minutes: Option<u32>,
}

/// Service fee 0 to RM 10.00 and travel time 1 to 120 minutes.
pub fn validate_platform_settings(input: &PlatformSettingsInput) -> EngineResult<()> {
    let mut errors = Vec::new();
    if input.service_fee_sen.is_some_and(|fee| fee > 1_000) {
        errors.push(FieldError::new(
            "service_fee_sen",
            "must be between RM 0.00 and RM 10.00",
        ));
    }
    if input
        .travel_minutes
        .is_some_and(|m| !(1..=120).contains(&m))
    {
        errors.push(FieldError::new(
            "travel_minutes",
            "must be between 1 and 120 minutes",
        ));
    }
    EngineError::check_fields(errors, "Check the platform settings.")
}
