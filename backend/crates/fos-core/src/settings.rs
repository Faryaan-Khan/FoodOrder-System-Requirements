//! Settings the administrator changes (FR05).

use serde::{Deserialize, Serialize};

use crate::{money::Sen, time::Timestamp};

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
