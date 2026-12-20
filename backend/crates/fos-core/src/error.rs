//! Errors the engine returns, in the shape of `EngineError` in
//! `docs/design/api/engine-api.ts`.
//!
//! Views switch on [`ErrorCode`], never on message text, and show
//! `field_errors` next to the fields they name.

use serde::{Deserialize, Serialize};

use crate::{order::Order, pricing::CartPricing};

/// Stable machine codes (engine contract section 7), serialised in `snake_case`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    Unauthenticated,
    Forbidden,
    NotFound,
    ValidationFailed,
    EmailTaken,
    InvalidCredentials,
    CartOtherStall,
    ItemUnavailable,
    StallClosed,
    OptionRulesViolated,
    QuantityOutOfRange,
    PriceChanged,
    InvalidTransition,
    VersionConflict,
    AlreadyRated,
    RatingWindowClosed,
    Offline,
    StorageFailure,
    Internal,
}

/// One problem with one field, addressed by a path such as `lines[0].quantity`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FieldError {
    pub field: String,
    pub message: String,
}

impl FieldError {
    pub fn new(field: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            field: field.into(),
            message: message.into(),
        }
    }
}

/// A refused request. `message` is always safe to show the person.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[error("{message}")]
pub struct EngineError {
    pub code: ErrorCode,
    pub message: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub field_errors: Vec<FieldError>,
    /// For `price_changed`: the new pricing so the view can show it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pricing: Option<Box<CartPricing>>,
    /// For `version_conflict`: the current order so the view can refresh.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub current: Option<Box<Order>>,
}

impl EngineError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            field_errors: Vec::new(),
            pricing: None,
            current: None,
        }
    }

    /// `validation_failed` listing every field at fault, or `Ok` when none are.
    pub fn check_fields(errors: Vec<FieldError>, message: &str) -> Result<(), EngineError> {
        if errors.is_empty() {
            Ok(())
        } else {
            Err(Self::new(ErrorCode::ValidationFailed, message).with_fields(errors))
        }
    }

    #[must_use]
    pub fn with_fields(mut self, errors: Vec<FieldError>) -> Self {
        self.field_errors = errors;
        self
    }

    #[must_use]
    pub fn with_pricing(mut self, pricing: CartPricing) -> Self {
        self.pricing = Some(Box::new(pricing));
        self
    }

    #[must_use]
    pub fn with_current(mut self, order: Order) -> Self {
        self.current = Some(Box::new(order));
        self
    }

    pub(crate) fn forbidden() -> Self {
        Self::new(ErrorCode::Forbidden, "This account can't do that.")
    }

    pub(crate) fn not_found(what: &str) -> Self {
        Self::new(ErrorCode::NotFound, format!("That {what} doesn't exist."))
    }
}

/// Shorthand for engine results.
pub type EngineResult<T> = Result<T, EngineError>;

#[cfg(test)]
mod tests {
    use super::*;

    /// Engine contract section 7 (error shape and codes)
    #[test]
    fn serialises_to_the_contract_shape() {
        let err = EngineError::new(ErrorCode::ValidationFailed, "Check the form.")
            .with_fields(vec![FieldError::new("email", "is not a valid email")]);
        let json = serde_json::to_value(&err).unwrap();
        assert_eq!(json["code"], "validation_failed");
        assert_eq!(json["field_errors"][0]["field"], "email");
        assert!(json.get("pricing").is_none());
        assert!(json.get("current").is_none());
    }

    /// Engine contract section 7 (error shape and codes)
    #[test]
    fn check_fields_passes_when_empty() {
        assert!(EngineError::check_fields(vec![], "x").is_ok());
        let err = EngineError::check_fields(vec![FieldError::new("a", "b")], "bad").unwrap_err();
        assert_eq!(err.code, ErrorCode::ValidationFailed);
        assert_eq!(err.to_string(), "bad");
    }

    /// Engine contract section 7 (error shape and codes)
    #[test]
    fn every_code_has_the_contract_spelling() {
        let codes = [
            (ErrorCode::CartOtherStall, "cart_other_stall"),
            (ErrorCode::OptionRulesViolated, "option_rules_violated"),
            (ErrorCode::QuantityOutOfRange, "quantity_out_of_range"),
            (ErrorCode::RatingWindowClosed, "rating_window_closed"),
            (ErrorCode::StorageFailure, "storage_failure"),
        ];
        for (code, text) in codes {
            assert_eq!(serde_json::to_value(code).unwrap(), text);
        }
    }
}
