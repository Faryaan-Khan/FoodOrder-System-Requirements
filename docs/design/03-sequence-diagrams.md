# 3. Interaction model: sequence diagrams

> Sommerville §5.2.2: sequence diagrams show the interactions between actors and objects for one use case, in time order from top to bottom.

Participants are the objects in [04-structural-model.md](04-structural-model.md). "Host" is the engine host running in each tab's Web Worker; "Core" is the Rust `fos-core` compiled to WASM. Each tab has its own host, and tabs share IndexedDB and the `fos-events` BroadcastChannel.

## 3.1 Place order (UC-05: FR05, FR09)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant V as CheckoutView
    participant H as Host (customer tab)
    participant K as Core (WASM)
    participant DB as IndexedDB
    participant BUS as OrderEventBus

    C->>V: Choose address and payment
    alt card_simulated
        V->>V: luhn_valid(number), card_expiry_valid(mm, yy)
        Note over V: Card fields stay in the view.<br/>Only the method is sent (FR09).
    end
    C->>V: Place order
    V->>H: placeOrder({address_id, payment, expected_total_sen, idempotency_key})
    H->>DB: read session, idempotency record
    alt key already used
        DB-->>H: earlier order id
        H-->>V: earlier Order
    else new key
        H->>DB: read cart, menu, stall, address
        H->>K: authorize(customer, place_order)
        H->>K: place_order({cart, menu, settings, actor, customer, address, payment, expected_total_sen, ids, now})
        alt rules fail
            K-->>H: Err(price_changed | item_unavailable | stall_closed)
            H-->>V: reject EngineError
            V-->>C: Show what changed
        else rules pass
            K-->>H: Ok(order v1 status placed, event order.placed)
            H->>DB: tx: put order, clear cart, save idempotency key, bump daily counter
            DB-->>H: committed
            H->>BUS: post order.placed (order v1)
            H-->>V: Order
            V-->>C: Order number and estimated delivery time
        end
    end
```

## 3.2 Kitchen accepts and moves an order (UC-10: FR14, FR15, NFR11)

Two tabs on one device: a kitchen tab and the customer's tracking tab.

```mermaid
sequenceDiagram
    autonumber
    participant BUS as OrderEventBus
    participant HK as Host (kitchen tab)
    participant QV as KitchenQueueView
    actor S as Kitchen staff
    participant K as Core (WASM)
    participant DB as IndexedDB
    participant HC as Host (customer tab)
    participant TV as TrackingView

    BUS-->>HK: order.placed (v1)
    HK->>K: authorize(kitchen of stall, view order)
    HK-->>QV: event
    QV->>QV: Add card to New, alert and optional sound
    S->>QV: Accept
    QV->>HK: acceptOrder(id, expectedVersion 1)
    HK->>DB: read order, stall
    HK->>K: transition(order, accept, actor, stall, settings, now)
    K-->>HK: Ok(order v2 accepted, ETA recalculated)
    HK->>DB: tx: put order if stored version is still 1
    DB-->>HK: committed
    HK->>BUS: post order.status_changed (v2)
    HK-->>QV: Order v2
    BUS-->>HC: order.status_changed (v2)
    HC->>HC: v2 newer than v1, keep
    HC-->>TV: event
    TV->>TV: Animate step to Accepted with time and new ETA
    Note over HK,TV: Start preparing and Mark ready repeat the same steps.<br/>Mark ready also writes the delivery plan.
```

## 3.3 Simulated delivery (UC-06: FR06)

No tab owns a timer. Any open tab applies steps that are due, and the version check makes sure each step happens once.

```mermaid
sequenceDiagram
    autonumber
    participant T1 as Host (tab 1)
    participant T2 as Host (tab 2)
    participant K as Core (WASM)
    participant DB as IndexedDB
    participant BUS as OrderEventBus

    loop every 1 s in each open tab
        T1->>DB: read orders in ready, picked_up, on_the_way
        T1->>K: due_delivery_steps(order, now)
        K-->>T1: [picked_up]
        T1->>K: transition(order v4, pick_up, delivery_provider, stall, settings, now)
        K-->>T1: Ok(order v5)
        T1->>DB: tx: put order if version is still 4
        DB-->>T1: committed
        T1->>BUS: order.status_changed (v5)
        T2->>DB: same order, same step
        T2->>DB: tx: put order if version is still 4
        DB-->>T2: version is 5, abort
        Note over T2: version_conflict is expected here and ignored
    end
```

## 3.4 Customer cancels while the kitchen starts (UC-07: FR12)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant HC as Host (customer tab)
    participant DB as IndexedDB
    participant HK as Host (kitchen tab)
    actor S as Kitchen staff
    participant K as Core (WASM)

    par at nearly the same moment
        S->>HK: startPreparing(id, expectedVersion 2)
        HK->>K: transition(accepted to preparing)
        K-->>HK: Ok(v3)
        HK->>DB: tx: put if version is 2
        DB-->>HK: committed (v3)
    and
        C->>HC: cancelOrder(id, expectedVersion 2)
        HC->>K: transition(accepted to cancelled)
        K-->>HC: Ok(v3 cancelled)
        HC->>DB: tx: put if version is 2
        DB-->>HC: abort, stored version is 3
    end
    HC->>DB: read current order
    HC-->>C: version_conflict with current order (Preparing)
    Note over C: The cancel button disappears,<br/>because cancel is not allowed from Preparing.
```

IndexedDB serialises read-write transactions on the same object store, so the "put if version is N" check inside one transaction is atomic across tabs.

## 3.5 Sign in per tab (UC-01: FR01, NFR12)

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant V as SignInView
    participant H as Host
    participant WC as Web Crypto
    participant DB as IndexedDB
    participant SS as sessionStorage

    U->>V: email, password
    V->>H: signIn({email, password})
    H->>DB: find account and credential by email
    alt no such account
        H->>WC: derive with a dummy salt (same cost, so timing is similar)
        H-->>V: invalid_credentials
    else found
        H->>WC: PBKDF2-SHA-256(password, salt, 310000)
        WC-->>H: derived key
        H->>H: constant-time compare with stored hash
        alt match
            H->>DB: put session (token, account, expires_at)
            H->>SS: store session token for this tab
            H-->>V: Session (account with role)
        else no match
            H-->>V: invalid_credentials
        end
    end
```

## 3.6 Owner removes a staff account (UC-11: FR20)

```mermaid
sequenceDiagram
    autonumber
    actor O as Stall owner
    participant HO as Host (owner tab)
    participant K as Core (WASM)
    participant DB as IndexedDB
    participant BUS as OrderEventBus
    participant HS as Host (staff tab)

    O->>HO: removeStaffAccount(staffId)
    HO->>K: authorize(owner of stall A, manage_staff, {stall_id: A})
    K-->>HO: ok
    HO->>DB: tx: delete account, credential and all its sessions
    DB-->>HO: committed
    HO->>BUS: session.ended (staffId)
    BUS-->>HS: session.ended (staffId)
    HS->>HS: clear token, show signed-out view
    Note over HS: Even if the message is missed, the next call<br/>re-reads the session, finds it gone and fails with unauthenticated.
```

## 3.7 First run in a new browser

```mermaid
sequenceDiagram
    autonumber
    actor U as Visitor
    participant V as SetupView
    participant H as Host
    participant K as Core (WASM)
    participant DB as IndexedDB

    V->>H: getCentreStatus()
    H->>DB: count administrators and stalls
    H-->>V: {has_admin: false, has_stalls: false}
    alt Set up your centre
        U->>V: name, email, password
        V->>H: setUpCentre(input)
        H->>DB: count administrators again
        H->>K: validate_centre_setup(input, has_admin)
        alt an administrator exists by now
            K-->>H: Err(forbidden)
            H-->>V: forbidden, show sign-in
        else first administrator
            K-->>H: ok
            H->>H: PBKDF2 hash (Web Crypto)
            H->>DB: tx: settings, account, credential, session, meta.setup = centre
            H-->>V: Session (admin), open admin screens
        end
    else Load sample centre
        U->>V: Load sample centre
        V->>H: loadSampleCentre()
        H->>K: can_load_sample(has_admin, has_stalls)
        K-->>H: ok
        H->>H: import `SampleCentreSeed` module, hash sample passwords
        H->>DB: tx: settings, stalls, sections, items, accounts, credentials, address, meta.setup = sample
        H-->>V: SampleLogin[]
        V-->>U: Sign-in screen listing the sample logins
    end
```
