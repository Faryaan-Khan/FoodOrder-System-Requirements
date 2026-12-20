# ADR-0009: Money as integer sen

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR10, FR05, FR13, FR16

## Context

NFR10 requires all money arithmetic in integer sen, never floating point. FR05 requires the total to equal subtotal plus delivery fee plus service fee with no rounding step; FR13 adds option price changes; FR16 bounds prices between RM 0.00 and RM 999.99.

## Decision

- In Rust, money is a `Sen(u32)` newtype with checked addition and multiplication; overflow is an error, not a wrap.
- In the contract, money fields are integers with names ending in `_sen`.
- Only `format_myr` turns sen into text ("RM 12.90"); views never divide by 100 themselves.

## Consequences

- No rounding errors and no rounding rules to agree on.
- Every price input in a view must be parsed into sen before reaching the engine.

## Alternatives considered

- Floating-point ringgit: rejected by NFR10.
- Decimal libraries: unnecessary when the smallest unit is a whole sen.
