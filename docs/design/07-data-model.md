# 7. Data model

> Sommerville §5.3 and §7.1: the data model fixes what is stored and how records relate, so the engine host, the core and the tests agree on one shape.

All data is stored in the browser, in one IndexedDB database named `fos` (ADR-0002, ADR-0007). Field types use the contract's names in [`api/engine-api.ts`](api/engine-api.ts): `Id` is a UUIDv7 string, `Sen` is an integer number of sen, times are ISO 8601 strings in UTC.

## 7.1 Entity relationship diagram

```mermaid
erDiagram
    ACCOUNT ||--o| CREDENTIAL : "has"
    ACCOUNT ||--o{ SESSION : "signed in as"
    ACCOUNT ||--o{ ADDRESS : "saves (customer)"
    STALL ||--o{ ACCOUNT : "employs (owner, kitchen)"
    STALL ||--o{ SECTION : "has"
    SECTION ||--o{ ITEM : "lists"
    ITEM ||--o{ OPTION_GROUP : "embeds"
    OPTION_GROUP ||--|{ OPTION_CHOICE : "embeds"
    ACCOUNT ||--o{ ORDER : "places (customer)"
    STALL ||--o{ ORDER : "receives"
    ORDER ||--|{ ORDER_LINE : "embeds snapshot"
    ORDER ||--|{ STATUS_EVENT : "embeds history"
    STALL ||--o{ ORDER_COUNTER : "numbers orders per day"
    ORDER ||--o| IDEMPOTENCY : "deduplicates"

    ACCOUNT {
        Id id PK
        string role "customer | kitchen | owner | admin"
        string name
        string email UK "lower-cased"
        Id stall_id FK "owner and kitchen only"
        bool must_change_password "temporary password (FR18, FR20)"
        datetime created_at
    }
    CREDENTIAL {
        Id account_id PK
        bytes salt "16 bytes"
        bytes hash "32 bytes"
        int iterations "310000"
    }
    SESSION {
        string token PK "random 256-bit, base64url"
        Id account_id FK
        datetime created_at
        datetime expires_at
    }
    ADDRESS {
        Id id PK
        Id account_id FK
        string label
        string line1
        string line2
        string postcode "5 digits"
        string city
        bool is_default
        datetime created_at "decides the next default"
    }
    STALL {
        Id id PK
        string slug UK
        string name
        string cuisine
        int delivery_fee_sen
        int prep_minutes
        json opening_hours "OpeningPeriod[]"
        bool paused
        bool suspended
        int rating_total
        int rating_count
        datetime updated_at
    }
    SECTION {
        Id id PK
        Id stall_id FK
        string name
        int sort_order
    }
    ITEM {
        Id id PK
        Id stall_id FK
        Id section_id FK
        string name
        string description
        int price_sen "0..99999"
        json tags "DietaryTag[]"
        bool available
        bool archived "soft delete"
        json option_groups "OptionGroup[] with choices"
        int sort_order
    }
    ORDER {
        Id id PK
        string number "A042"
        Id customer_id FK "kept after anonymising"
        string customer_name "Deleted customer after NFR05"
        Id stall_id FK
        string stall_name
        string status
        int version
        int subtotal_sen
        int delivery_fee_sen
        int service_fee_sen
        int total_sen
        string payment_method
        string payment_status
        json address "snapshot, cleared after NFR05"
        datetime placed_at
        string placed_day "YYYY-MM-DD in Asia/Kuala_Lumpur"
        datetime estimated_delivery_at
        json delivery_plan
        int rating
    }
    ORDER_LINE {
        Id item_id
        json option_ids
        string name
        json option_names
        int unit_price_sen
        int quantity
        int line_total_sen
        string note
    }
    STATUS_EVENT {
        string from
        string to
        string actor
        datetime at
        string reason
    }
    ORDER_COUNTER {
        Id stall_id PK
        string day PK
        int next
    }
    IDEMPOTENCY {
        Id key PK
        Id order_id FK
        Id account_id
        datetime created_at
    }
```

`OPTION_GROUP`, `OPTION_CHOICE`, `ORDER_LINE` and `STATUS_EVENT` are embedded in their parent record, not separate stores: they are always read and written with it, and embedding keeps every order change to one record and one version check.

## 7.2 IndexedDB object stores

Schema version 1. Upgrades are numbered and run in `onupgradeneeded`; each upgrade only adds stores or indexes, or migrates data forward.

| Store | Key path | Indexes | Notes |
| --- | --- | --- | --- |
| `accounts` | `id` | `email` (unique), `stall_id` | Email stored lower-cased |
| `credentials` | `account_id` | | Deleted with the account |
| `sessions` | `token` | `account_id` | Re-read on every engine call (ADR-0006) |
| `addresses` | `id` | `account_id` | |
| `stalls` | `id` | `slug` (unique) | |
| `sections` | `id` | `stall_id` | |
| `items` | `id` | `stall_id`, `section_id` | Option groups embedded |
| `orders` | `id` | `customer_id`, `[stall_id, status]`, `status`, `[stall_id, placed_day]` | `status` index drives the delivery tick; `[stall_id, status]` drives the kitchen queue |
| `order_counters` | `[stall_id, day]` | | Gives "A001", "A002" … per stall per day |
| `idempotency` | `key` | `created_at` | Entries older than 24 hours are purged on start |
| `cart` | `id` (always `"device"`) | | One cart per device, works signed out |
| `settings` | `id` (always `"platform"`) | | `PlatformSettings` |
| `meta` | `id` | | `schema_version`, `setup` (`none`, `centre` or `sample`) |

### Transactions

| Engine operation | Stores in one read-write transaction |
| --- | --- |
| `placeOrder` | `orders`, `cart`, `idempotency`, `order_counters` |
| Any status move | `orders` (put only if stored `version` equals expected) |
| `rateOrder` | `orders`, `stalls` |
| `register` | `accounts`, `credentials`, `sessions` |
| `deleteAccount` | `accounts`, `credentials`, `sessions`, `addresses`, `cart`, `orders` (anonymise) |
| `removeStaffAccount` | `accounts`, `credentials`, `sessions` |
| `createStall` | `stalls`, `accounts`, `credentials` |
| Menu edits | `sections`, `items`, `stalls` (`updated_at`) |

## 7.3 Data rules

| Rule | Enforced by | Requirement |
| --- | --- | --- |
| Email unique, case-insensitive | `email` unique index on lower-cased value | FR01 |
| Password never stored in plain text | Only `credentials.hash` and `salt` are stored | FR01, NFR04 |
| No card number, expiry or CVV anywhere | The engine never receives them; tests search storage after a card payment | FR09, NFR04 |
| Postcode exactly five digits | `validate_address` | FR11 |
| One default address per customer | `addresses` updated in one transaction; `next_default_address` | FR11 |
| Price 0 to 99 999 sen | `validate_menu_item` | FR16 |
| Order prices never change after placing | Lines are snapshots | FR16 |
| Order number unique per stall per day | `order_counters` in the placing transaction | FR05 |
| After account deletion: no account, credential, address, cart; orders anonymised | `deleteAccount` transaction | NFR05 |

## 7.4 First-run and sample data

A new browser has an empty database and nothing is seeded automatically. Until an administrator exists, the app shows the set-up screen (engine contract, first run).

| Choice | What is written |
| --- | --- |
| Set up your centre | One administrator in `accounts` and `credentials`, a session, `settings` with defaults (service fee 50 sen, travel 15 minutes), `meta.setup = "centre"` |
| Load sample centre | From the front end's `SampleCentreSeed` module: `settings`, at least three sample stalls with sections, items, option groups, opening hours and ratings, and sample accounts with made-up names and `example.com` emails (at least one per role, an owner and a kitchen account for at least two stalls, and a customer with one saved address); `meta.setup = "sample"` |

Removing the sample centre (administrator only) deletes every record in the `fos` database and returns the browser to the set-up screen.

The sample passwords are public by design and are shown on the sign-in screen, and sample accounts are never asked to change them. The host hashes them with PBKDF2 before writing `credentials`, so storage holds no plain-text password (NFR04).
