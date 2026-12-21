//! Time without a clock.
//!
//! The engine never reads the system clock: the host passes `now` into every
//! rule that depends on time, which keeps each answer repeatable in tests.
//! On the wire a moment is an ISO 8601 string in UTC; inside the engine it is
//! whole milliseconds since the Unix epoch.

use std::{fmt, str::FromStr};

use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// Malaysia's fixed offset from UTC, in minutes (UTC+08:00, no daylight saving).
pub const MYT_OFFSET_MINUTES: i64 = 8 * 60;

const MS_PER_SECOND: i64 = 1_000;
const MS_PER_MINUTE: i64 = 60 * MS_PER_SECOND;
const MINUTES_PER_DAY: i64 = 24 * 60;
const MS_PER_DAY: i64 = MINUTES_PER_DAY * MS_PER_MINUTE;

/// A moment in time, serialised as `2026-12-20T03:56:00.000Z`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Timestamp(i64);

/// The text was not an ISO 8601 UTC timestamp the engine understands.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("expected an ISO 8601 UTC time such as 2026-12-20T03:56:00Z, got {0:?}")]
pub struct BadTimestamp(pub String);

impl Timestamp {
    #[must_use]
    pub const fn from_millis(ms: i64) -> Self {
        Self(ms)
    }

    #[must_use]
    pub const fn millis(self) -> i64 {
        self.0
    }

    #[must_use]
    pub const fn plus_minutes(self, minutes: i64) -> Self {
        Self(self.0.saturating_add(minutes.saturating_mul(MS_PER_MINUTE)))
    }

    #[must_use]
    pub const fn plus_days(self, days: i64) -> Self {
        Self(self.0.saturating_add(days.saturating_mul(MS_PER_DAY)))
    }

    /// Whole minutes since local midnight in Malaysia, and the local weekday
    /// (0 = Monday ... 6 = Sunday).
    #[must_use]
    pub fn myt_week_position(self) -> (u8, i64) {
        let local_minutes = self.0.div_euclid(MS_PER_MINUTE) + MYT_OFFSET_MINUTES;
        let days = local_minutes.div_euclid(MINUTES_PER_DAY);
        // 1970-01-01 was a Thursday, index 3 when Monday is 0.
        let weekday = u8::try_from((days + 3).rem_euclid(7)).unwrap_or(0);
        (weekday, local_minutes.rem_euclid(MINUTES_PER_DAY))
    }

    /// Local (Malaysia) calendar year and month.
    #[must_use]
    pub fn myt_year_month(self) -> (i64, i64) {
        let local = self.0 + MYT_OFFSET_MINUTES * MS_PER_MINUTE;
        let (year, month, _) = civil_from_days(local.div_euclid(MS_PER_DAY));
        (year, month)
    }

    /// The instant of local midnight (Malaysia) that starts this moment's day.
    #[must_use]
    pub fn myt_midnight(self) -> Self {
        let offset = MYT_OFFSET_MINUTES * MS_PER_MINUTE;
        Self((self.0 + offset).div_euclid(MS_PER_DAY) * MS_PER_DAY - offset)
    }
}

/// Days since 1970-01-01 for a proleptic Gregorian date (H. Hinnant's algorithm).
fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let y = if month <= 2 { year - 1 } else { year };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (month + 9) % 12;
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// The inverse of [`days_from_civil`].
fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    (year, month, day)
}

fn days_in_month(year: i64, month: i64) -> i64 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        _ if (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 => 29,
        _ => 28,
    }
}

impl FromStr for Timestamp {
    type Err = BadTimestamp;

    /// Accepts `YYYY-MM-DDTHH:MM[:SS[.fff]]` followed by `Z` or `±HH:MM`.
    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let bad = || BadTimestamp(text.to_owned());
        let b = text.as_bytes();
        let num = |range: std::ops::Range<usize>| -> Result<i64, BadTimestamp> {
            let part = text.get(range).ok_or_else(bad)?;
            if part.bytes().all(|c| c.is_ascii_digit()) {
                part.parse().map_err(|_| bad())
            } else {
                Err(bad())
            }
        };
        if b.len() < 17
            || b[4] != b'-'
            || b[7] != b'-'
            || !matches!(b[10], b'T' | b't')
            || b[13] != b':'
        {
            return Err(bad());
        }
        let (year, month, day) = (num(0..4)?, num(5..7)?, num(8..10)?);
        let (hour, minute) = (num(11..13)?, num(14..16)?);
        let mut i = 16;
        let mut second = 0;
        let mut millis = 0;
        if b.get(i) == Some(&b':') {
            second = num(i + 1..i + 3)?;
            i += 3;
            if b.get(i) == Some(&b'.') {
                let start = i + 1;
                let mut end = start;
                while b.get(end).is_some_and(u8::is_ascii_digit) {
                    end += 1;
                }
                if end == start {
                    return Err(bad());
                }
                // Keep milliseconds, drop finer digits.
                let digits = &text[start..end.min(start + 3)];
                millis = digits.parse::<i64>().map_err(|_| bad())?
                    * 10_i64.pow(3 - u32::try_from(digits.len()).unwrap_or(3));
                i = end;
            }
        }
        let offset_minutes = match b.get(i..) {
            Some([b'Z' | b'z']) => 0,
            Some([sign @ (b'+' | b'-'), _, _, b':', _, _]) => {
                let magnitude = num(i + 1..i + 3)? * 60 + num(i + 4..i + 6)?;
                if *sign == b'-' { -magnitude } else { magnitude }
            }
            _ => return Err(bad()),
        };
        if !(1..=12).contains(&month)
            || !(1..=days_in_month(year, month)).contains(&day)
            || hour > 23
            || minute > 59
            || second > 59
        {
            return Err(bad());
        }
        let days = days_from_civil(year, month, day);
        let minutes = days * MINUTES_PER_DAY + hour * 60 + minute - offset_minutes;
        Ok(Self(
            minutes * MS_PER_MINUTE + second * MS_PER_SECOND + millis,
        ))
    }
}

impl fmt::Display for Timestamp {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let days = self.0.div_euclid(MS_PER_DAY);
        let rest = self.0.rem_euclid(MS_PER_DAY);
        let (year, month, day) = civil_from_days(days);
        let hour = rest / (60 * MS_PER_MINUTE);
        let minute = rest / MS_PER_MINUTE % 60;
        let second = rest / MS_PER_SECOND % 60;
        let millis = rest % MS_PER_SECOND;
        write!(
            f,
            "{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z"
        )
    }
}

impl Serialize for Timestamp {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

impl<'de> Deserialize<'de> for Timestamp {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let text = String::deserialize(deserializer)?;
        text.parse().map_err(serde::de::Error::custom)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ts(s: &str) -> Timestamp {
        s.parse().unwrap()
    }

    /// UT-CORE-12
    #[test]
    fn parses_and_formats_round_trip() {
        let t = ts("2026-12-20T03:56:00Z");
        assert_eq!(t.to_string(), "2026-12-20T03:56:00.000Z");
        assert_eq!(ts(&t.to_string()), t);
        assert_eq!(ts("1970-01-01T00:00:00.000Z").millis(), 0);
        assert_eq!(ts("2026-12-20T03:56:07.25Z").millis() % 1_000, 250);
        assert_eq!(ts("2026-12-20T03:56:07.123456Z").millis() % 1_000, 123);
    }

    /// UT-CORE-12
    #[test]
    fn applies_offsets() {
        assert_eq!(ts("2026-12-20T11:56+08:00"), ts("2026-12-20T03:56:00Z"));
        assert_eq!(ts("2026-12-19T22:56:00-05:00"), ts("2026-12-20T03:56:00Z"));
    }

    /// UT-CORE-12
    #[test]
    fn rejects_malformed_text() {
        for bad in [
            "",
            "2026-12-20",
            "2026-12-20T03:56:00",
            "2026-13-01T00:00Z",
            "2026-02-29T00:00Z",
            "2026-12-20T24:00Z",
            "2026-12-20T03:56:00.Z",
            "2026-12-20T03:56:00+0800",
            "20x6-12-20T03:56Z",
        ] {
            assert!(bad.parse::<Timestamp>().is_err(), "{bad} should fail");
        }
        assert!("2024-02-29T00:00Z".parse::<Timestamp>().is_ok());
    }

    /// UT-CORE-12
    #[test]
    fn handles_dates_before_the_epoch_and_leap_centuries() {
        let t = ts("1969-12-31T23:59:59.999Z");
        assert_eq!(t.millis(), -1);
        assert_eq!(t.to_string(), "1969-12-31T23:59:59.999Z");
        assert_eq!(
            ts("2000-02-29T12:00Z").to_string(),
            "2000-02-29T12:00:00.000Z"
        );
        assert!("1900-02-29T00:00Z".parse::<Timestamp>().is_err());
    }

    /// UT-CORE-12
    #[test]
    fn local_week_position_uses_malaysia_time() {
        // Sunday 11:56 in Kuala Lumpur.
        assert_eq!(
            ts("2026-12-20T03:56:00Z").myt_week_position(),
            (6, 11 * 60 + 56)
        );
        // 16:30Z Sunday is 00:30 Monday in Malaysia.
        assert_eq!(ts("2026-12-20T16:30:00Z").myt_week_position(), (0, 30));
        assert_eq!(Timestamp::from_millis(0).myt_week_position(), (3, 8 * 60));
    }

    /// UT-CORE-12
    #[test]
    fn local_year_month() {
        assert_eq!(ts("2026-12-31T15:59:59Z").myt_year_month(), (2026, 12));
        assert_eq!(ts("2026-12-31T16:00:00Z").myt_year_month(), (2027, 1));
    }

    /// UT-CORE-12
    #[test]
    fn local_midnight() {
        assert_eq!(
            ts("2026-12-20T03:56:00Z").myt_midnight(),
            ts("2026-12-19T16:00:00Z")
        );
        assert_eq!(
            ts("2026-12-20T16:30:00Z").myt_midnight(),
            ts("2026-12-20T16:00:00Z")
        );
    }

    /// UT-CORE-12
    #[test]
    fn serde_uses_iso_strings() {
        let t = ts("2026-12-20T03:56:00Z");
        assert_eq!(
            serde_json::to_string(&t).unwrap(),
            "\"2026-12-20T03:56:00.000Z\""
        );
        assert!(serde_json::from_str::<Timestamp>("\"nope\"").is_err());
    }

    /// UT-CORE-12
    #[test]
    fn arithmetic() {
        let t = ts("2026-12-20T03:56:00Z");
        assert_eq!(t.plus_minutes(64).to_string(), "2026-12-20T05:00:00.000Z");
        assert_eq!(t.plus_days(7).to_string(), "2026-12-27T03:56:00.000Z");
    }
}
