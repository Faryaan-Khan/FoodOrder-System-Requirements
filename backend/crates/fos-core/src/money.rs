//! Money as whole sen.
//!
//! Floating point never touches prices. Sums use checked arithmetic and fail
//! past [`Sen::MAX`], the largest amount the API contract accepts.

use std::fmt;

use serde::{Deserialize, Serialize};

/// An amount in sen (1 MYR = 100 sen).
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default, Serialize, Deserialize,
)]
#[serde(try_from = "u64", into = "u64")]
pub struct Sen(u64);

/// Raised when an amount goes past [`Sen::MAX`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
#[error("amount exceeds the maximum of {} sen", Sen::MAX.0)]
pub struct Overflow;

impl Sen {
    /// Upper bound for any single amount: RM 1,000,000.00.
    pub const MAX: Sen = Sen(100_000_000);
    pub const ZERO: Sen = Sen(0);

    /// Builds an amount, rejecting values above [`Sen::MAX`].
    pub const fn new(value: u64) -> Result<Self, Overflow> {
        if value > Self::MAX.0 {
            Err(Overflow)
        } else {
            Ok(Sen(value))
        }
    }

    /// Whole ringgit plus sen, for literals in tests and seed data.
    #[must_use]
    pub const fn rm(ringgit: u64, sen: u64) -> Self {
        Sen(ringgit * 100 + sen)
    }

    #[must_use]
    pub const fn get(self) -> u64 {
        self.0
    }

    pub fn checked_add(self, other: Sen) -> Result<Sen, Overflow> {
        self.0
            .checked_add(other.0)
            .ok_or(Overflow)
            .and_then(Sen::new)
    }

    pub fn checked_mul(self, factor: u32) -> Result<Sen, Overflow> {
        self.0
            .checked_mul(u64::from(factor))
            .ok_or(Overflow)
            .and_then(Sen::new)
    }

    /// Adds, stopping at [`Sen::MAX`].
    #[must_use]
    pub fn saturating_add(self, other: Sen) -> Sen {
        Sen(self.0.saturating_add(other.0).min(Self::MAX.0))
    }

    /// Multiplies, stopping at [`Sen::MAX`].
    #[must_use]
    pub fn saturating_mul(self, factor: u32) -> Sen {
        Sen(self.0.saturating_mul(u64::from(factor)).min(Self::MAX.0))
    }

    /// Adds every amount, failing on overflow.
    pub fn sum<I: IntoIterator<Item = Sen>>(amounts: I) -> Result<Sen, Overflow> {
        amounts.into_iter().try_fold(Sen::ZERO, Sen::checked_add)
    }
}

impl TryFrom<u64> for Sen {
    type Error = Overflow;
    fn try_from(value: u64) -> Result<Self, Self::Error> {
        Sen::new(value)
    }
}

impl From<Sen> for u64 {
    fn from(value: Sen) -> Self {
        value.0
    }
}

/// Formats sen as Malaysian ringgit, for example `RM 12.90` (NFR10).
#[must_use]
pub fn format_myr(amount: Sen) -> String {
    amount.to_string()
}

impl fmt::Display for Sen {
    /// Formats as `RM 1,234.50`.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let ringgit = self.0 / 100;
        let sen = self.0 % 100;
        let digits = ringgit.to_string();
        let mut grouped = String::with_capacity(digits.len() + digits.len() / 3);
        for (i, ch) in digits.chars().enumerate() {
            if i > 0 && (digits.len() - i) % 3 == 0 {
                grouped.push(',');
            }
            grouped.push(ch);
        }
        write!(f, "RM {grouped}.{sen:02}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// UT-CORE-09
    #[test]
    fn displays_as_ringgit() {
        assert_eq!(Sen::rm(8, 50).to_string(), "RM 8.50");
        assert_eq!(Sen::new(5).unwrap().to_string(), "RM 0.05");
        assert_eq!(Sen::rm(1_234_567, 0).to_string(), "RM 1,234,567.00");
        assert_eq!(Sen::MAX.to_string(), "RM 1,000,000.00");
    }

    /// UT-CORE-09
    #[test]
    fn rejects_above_max() {
        assert_eq!(Sen::new(100_000_001), Err(Overflow));
        assert_eq!(Sen::MAX.checked_add(Sen::new(1).unwrap()), Err(Overflow));
        assert_eq!(Sen::MAX.checked_mul(2), Err(Overflow));
        assert!(serde_json::from_str::<Sen>("100000001").is_err());
    }

    /// UT-CORE-09
    #[test]
    fn sums_and_multiplies() {
        let total = Sen::sum([Sen::rm(1, 0), Sen::rm(2, 50), Sen::new(5).unwrap()]).unwrap();
        assert_eq!(total, Sen::new(355).unwrap());
        assert_eq!(Sen::rm(8, 50).checked_mul(3).unwrap(), Sen::rm(25, 50));
    }

    /// UT-CORE-09
    #[test]
    fn saturating_arithmetic_stops_at_max() {
        assert_eq!(Sen::MAX.saturating_add(Sen::rm(1, 0)), Sen::MAX);
        assert_eq!(Sen::MAX.saturating_mul(3), Sen::MAX);
        assert_eq!(Sen::rm(1, 0).saturating_mul(3), Sen::rm(3, 0));
        assert_eq!(format_myr(Sen::rm(12, 90)), "RM 12.90");
    }

    /// UT-CORE-09
    #[test]
    fn serialises_as_plain_integer() {
        assert_eq!(serde_json::to_string(&Sen::rm(8, 50)).unwrap(), "850");
        assert_eq!(serde_json::from_str::<Sen>("850").unwrap(), Sen::rm(8, 50));
    }
}
