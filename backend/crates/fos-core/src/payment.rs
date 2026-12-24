//! Format checks for the simulated card form (FR09).
//!
//! Card details are checked in the view and never stored or passed to the
//! engine; these functions only answer "does this look like a card".

use crate::time::Timestamp;

/// Luhn check on a card number. Spaces and dashes are ignored; anything else
/// that is not a digit fails, as does a length outside 12 to 19 digits.
#[must_use]
pub fn luhn_valid(card_number: &str) -> bool {
    let mut digits = Vec::with_capacity(19);
    for c in card_number.chars() {
        match c {
            ' ' | '-' => {}
            '0'..='9' => digits.push(u32::from(c) - u32::from('0')),
            _ => return false,
        }
    }
    if !(12..=19).contains(&digits.len()) {
        return false;
    }
    let sum: u32 = digits
        .iter()
        .rev()
        .enumerate()
        .map(|(i, &d)| {
            if i % 2 == 1 {
                let doubled = d * 2;
                if doubled > 9 { doubled - 9 } else { doubled }
            } else {
                d
            }
        })
        .sum();
    sum % 10 == 0
}

/// Whether a card expiring at the end of `month`/`year` is still valid at
/// `now` (Malaysian calendar). Two-digit years mean 20xx.
#[must_use]
pub fn card_expiry_valid(month: u32, year: u32, now: Timestamp) -> bool {
    if !(1..=12).contains(&month) {
        return false;
    }
    let year = match year {
        0..=99 => 2000 + i64::from(year),
        1000..=9999 => i64::from(year),
        _ => return false,
    };
    let (now_year, now_month) = now.myt_year_month();
    (year, i64::from(month)) >= (now_year, now_month)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// UT-CORE-08
    #[test]
    fn accepts_known_test_numbers() {
        assert!(luhn_valid("4242 4242 4242 4242"));
        assert!(luhn_valid("5555-5555-5555-4444"));
        assert!(luhn_valid("378282246310005"));
    }

    /// UT-CORE-08
    #[test]
    fn rejects_bad_numbers() {
        assert!(!luhn_valid("4242 4242 4242 4241"));
        assert!(!luhn_valid("4242a42424242424"));
        assert!(!luhn_valid("42424242424")); // too short
        assert!(!luhn_valid("42424242424242424242")); // too long
        assert!(!luhn_valid(""));
    }

    /// UT-CORE-08
    #[test]
    fn expiry_runs_to_the_end_of_the_month() {
        let now: Timestamp = "2026-12-20T03:56:00Z".parse().unwrap();
        assert!(card_expiry_valid(12, 26, now));
        assert!(card_expiry_valid(1, 2027, now));
        assert!(!card_expiry_valid(11, 26, now));
        assert!(!card_expiry_valid(13, 27, now));
        assert!(!card_expiry_valid(0, 27, now));
        assert!(!card_expiry_valid(1, 100, now));
    }
}
