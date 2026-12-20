//! Who may do what (NFR12), and the account and address field rules
//! (FR01, FR11).
//!
//! The view hides what a role cannot do, but the engine asks [`authorize`]
//! before every action regardless.

use serde::{Deserialize, Serialize};

use crate::error::{EngineError, EngineResult, FieldError};

/// Account roles (NFR12). Every account has exactly one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Customer,
    Kitchen,
    Owner,
    Admin,
}

/// The role behind a request: an account role, `anonymous` when no one is
/// signed in, or the engine's own `delivery_provider` and `system` actors,
/// which act only through order transitions.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActorRole {
    Anonymous,
    Customer,
    Kitchen,
    Owner,
    Admin,
    DeliveryProvider,
    System,
}

impl From<Role> for ActorRole {
    fn from(role: Role) -> Self {
        match role {
            Role::Customer => Self::Customer,
            Role::Kitchen => Self::Kitchen,
            Role::Owner => Self::Owner,
            Role::Admin => Self::Admin,
        }
    }
}

/// Who is acting, built by the host from the tab's session. Kitchen staff and
/// owners carry their stall.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Actor {
    #[serde(default)]
    pub account_id: Option<String>,
    pub role: ActorRole,
    #[serde(default)]
    pub stall_id: Option<String>,
}

impl Actor {
    /// Kitchen staff or the owner of this stall.
    pub(crate) fn works_at(&self, stall_id: &str) -> bool {
        matches!(self.role, ActorRole::Kitchen | ActorRole::Owner)
            && self.stall_id.as_deref() == Some(stall_id)
    }

    /// The signed-in customer with this account id.
    pub(crate) fn is_customer(&self, account_id: &str) -> bool {
        self.role == ActorRole::Customer && self.account_id.as_deref() == Some(account_id)
    }
}

/// A signed-in account.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Account {
    pub id: String,
    pub role: Role,
    pub name: String,
    pub email: String,
    pub stall_id: Option<String>,
    pub created_at: crate::time::Timestamp,
    /// Set on accounts made with a temporary password (a stall's owner or
    /// kitchen staff) until they choose their own (FR18, FR20).
    #[serde(default)]
    pub must_change_password: bool,
}

/// Actions the core checks (NFR12): the operation groups of the permission
/// matrix in `engine-api.md` section 2, plus every order move.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CoreAction {
    SetUpCentre,
    RemoveSampleCentre,
    ViewOrder,
    PlaceOrder,
    ManageAddresses,
    UseCart,
    ManageMenu,
    ManageStallSettings,
    ManageStaff,
    AdministerStalls,
    ManagePlatformSettings,
    DeleteAccount,
    Accept,
    Reject,
    StartPreparing,
    MarkReady,
    Cancel,
    PickUp,
    Depart,
    Deliver,
    Rate,
}

/// What the action touches, where it matters.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct Resource {
    #[serde(default)]
    pub stall_id: Option<String>,
    #[serde(default)]
    pub customer_id: Option<String>,
}

/// Allows `action`, or refuses it with `forbidden` (NFR12).
///
/// An order the actor may not see at all (another customer's, another
/// stall's) fails with `not_found` instead, so its existence is not revealed.
pub fn authorize(actor: &Actor, action: CoreAction, resource: &Resource) -> EngineResult<()> {
    use ActorRole as R;
    use CoreAction as A;
    let own_stall = resource
        .stall_id
        .as_deref()
        .is_some_and(|id| actor.works_at(id));
    let owns = resource
        .customer_id
        .as_deref()
        .is_some_and(|id| actor.is_customer(id));
    let signed_in = actor.account_id.is_some();
    let order_scoped = matches!(
        action,
        A::ViewOrder
            | A::Accept
            | A::Reject
            | A::StartPreparing
            | A::MarkReady
            | A::Cancel
            | A::Rate
    );
    let can_see_order = match actor.role {
        R::Customer => owns,
        R::Kitchen | R::Owner => own_stall,
        R::Admin | R::DeliveryProvider | R::System => true,
        R::Anonymous => false,
    };
    if order_scoped && signed_in && !can_see_order {
        return Err(EngineError::not_found("order"));
    }

    let allowed = match action {
        A::SetUpCentre => actor.role == R::Anonymous,
        A::ViewOrder => can_see_order,
        A::PlaceOrder | A::ManageAddresses | A::DeleteAccount => {
            actor.role == R::Customer && signed_in
        }
        A::UseCart => matches!(actor.role, R::Anonymous | R::Customer),
        A::ManageMenu | A::ManageStallSettings | A::ManageStaff => {
            actor.role == R::Owner && own_stall
        }
        A::AdministerStalls | A::ManagePlatformSettings | A::RemoveSampleCentre => {
            actor.role == R::Admin && signed_in
        }
        A::Accept | A::Reject | A::StartPreparing | A::MarkReady => own_stall,
        A::Cancel | A::Rate => owns,
        A::PickUp | A::Depart | A::Deliver => matches!(actor.role, R::DeliveryProvider | R::System),
    };
    if allowed {
        Ok(())
    } else {
        Err(EngineError::forbidden())
    }
}

/// Sign-up form (FR01).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RegisterInput {
    pub name: String,
    pub email: String,
    pub password: String,
}

/// A deliberately loose email check: one `@`, something before it, a dot in
/// the domain and no spaces. The real check is whether mail arrives.
#[must_use]
pub fn email_looks_valid(email: &str) -> bool {
    let email = email.trim();
    let Some((local, domain)) = email.split_once('@') else {
        return false;
    };
    !local.is_empty()
        && email.len() <= 254
        && !domain.contains('@')
        && !email.chars().any(char::is_whitespace)
        && domain.split('.').count() >= 2
        && domain.split('.').all(|part| !part.is_empty())
}

/// Checks the sign-up form: name 1 to 80 characters, a valid email and a
/// password of at least 8 characters (FR01).
pub fn validate_registration(input: &RegisterInput) -> EngineResult<()> {
    let mut errors = Vec::new();
    let name = input.name.trim().chars().count();
    if name == 0 {
        errors.push(FieldError::new("name", "can't be empty"));
    } else if name > 80 {
        errors.push(FieldError::new("name", "must be at most 80 characters"));
    }
    if !email_looks_valid(&input.email) {
        errors.push(FieldError::new("email", "enter a valid email address"));
    }
    if input.password.chars().count() < 8 {
        errors.push(FieldError::new("password", "must be at least 8 characters"));
    }
    EngineError::check_fields(errors, "Check the sign-up details.")
}

/// A delivery address as entered (FR11).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AddressInput {
    pub label: String,
    pub line1: String,
    #[serde(default)]
    pub line2: Option<String>,
    pub postcode: String,
    pub city: String,
    #[serde(default)]
    pub make_default: Option<bool>,
}

/// A saved delivery address.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Address {
    pub id: String,
    pub label: String,
    pub line1: String,
    pub line2: Option<String>,
    pub postcode: String,
    pub city: String,
    pub is_default: bool,
}

fn required(errors: &mut Vec<FieldError>, field: &str, value: &str, max: usize) {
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

/// Checks an address: label, first line and city filled in, and a postcode of
/// exactly five digits (FR11).
pub fn validate_address(input: &AddressInput) -> EngineResult<()> {
    let mut errors = Vec::new();
    required(&mut errors, "label", &input.label, 40);
    required(&mut errors, "line1", &input.line1, 120);
    if input
        .line2
        .as_deref()
        .is_some_and(|l| l.trim().chars().count() > 120)
    {
        errors.push(FieldError::new("line2", "must be at most 120 characters"));
    }
    let postcode = input.postcode.trim();
    if postcode.len() != 5 || !postcode.bytes().all(|b| b.is_ascii_digit()) {
        errors.push(FieldError::new("postcode", "must be exactly 5 digits"));
    }
    required(&mut errors, "city", &input.city, 60);
    EngineError::check_fields(errors, "Check the address.")
}

/// The address that becomes default after the default one is removed: the
/// most recently added of those left (FR11). `created_order` lists address
/// ids oldest first; addresses missing from it count as oldest.
#[must_use]
pub fn next_default_address(remaining: &[Address], created_order: &[String]) -> Option<String> {
    if let Some(current) = remaining.iter().find(|a| a.is_default) {
        return Some(current.id.clone());
    }
    created_order
        .iter()
        .rev()
        .find(|id| remaining.iter().any(|a| &a.id == *id))
        .cloned()
        .or_else(|| remaining.last().map(|a| a.id.clone()))
}

/// Checks the first-run "Set up your centre" form (FR21): refused with
/// `forbidden` once an administrator exists, so a later visitor can't claim
/// the role; otherwise the same rules as registration.
pub fn validate_centre_setup(input: &RegisterInput, has_admin: bool) -> EngineResult<()> {
    if has_admin {
        return Err(EngineError::new(
            crate::error::ErrorCode::Forbidden,
            "This centre has already been set up.",
        ));
    }
    validate_registration(input)
}

/// Whether "Load sample centre" may run (FR21): only while there is no
/// administrator and no stall, so sample data never mixes with real data.
pub fn can_load_sample(has_admin: bool, has_stalls: bool) -> EngineResult<()> {
    if has_admin || has_stalls {
        return Err(EngineError::new(
            crate::error::ErrorCode::Forbidden,
            "The sample centre can only be loaded into an empty browser.",
        ));
    }
    Ok(())
}

/// Whether "Remove sample centre" may run (FR21): only an administrator,
/// and only while the sample centre is loaded.
pub fn can_remove_sample(actor: &Actor, sample_loaded: bool) -> EngineResult<()> {
    authorize(actor, CoreAction::RemoveSampleCentre, &Resource::default())?;
    if !sample_loaded {
        return Err(EngineError::new(
            crate::error::ErrorCode::Forbidden,
            "There is no sample centre to remove.",
        ));
    }
    Ok(())
}

/// Checks a new password (FR01, FR18, FR20): at least 8 characters and
/// different from the current one. The host compares against the stored
/// hash and passes the answer as `same_as_current`.
pub fn validate_password_change(new_password: &str, same_as_current: bool) -> EngineResult<()> {
    let mut errors = Vec::new();
    if new_password.chars().count() < 8 {
        errors.push(FieldError::new(
            "new_password",
            "must be at least 8 characters",
        ));
    } else if same_as_current {
        errors.push(FieldError::new(
            "new_password",
            "must be different from your current password",
        ));
    }
    EngineError::check_fields(errors, "Choose a different password.")
}
