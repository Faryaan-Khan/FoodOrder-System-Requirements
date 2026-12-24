//! Business rules of the food ordering system.
//!
//! Every rule lives here: money, pricing, carts, the order state machine,
//! permissions, delivery estimates, ranking, search and ratings. The crate
//! does no I/O, reads no clock and makes no random numbers; the host passes in
//! the current time and any new ids. That keeps every rule deterministic, so
//! it is tested natively and runs unchanged in the browser through the
//! `fos-engine` WebAssembly package.
//!
//! Types serialise to exactly the shapes in `docs/design/api/engine-api.ts`.
//! All money is an integer number of sen (1 MYR = 100 sen), see [`Sen`].

pub mod auth;
pub mod cart;
pub mod catalogue;
pub mod error;
pub mod menu;
pub mod money;
pub mod order;
pub mod payment;
pub mod pricing;
pub mod settings;
pub mod time;

pub use error::{EngineError, EngineResult, ErrorCode, FieldError};
pub use money::{Sen, format_myr};
pub use time::Timestamp;
