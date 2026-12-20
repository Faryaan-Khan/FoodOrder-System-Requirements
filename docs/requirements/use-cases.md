# Use cases

Part of the [Food Ordering System requirements](README.md). Use cases describe the interactions between the system and its actors (Sommerville, *Software Engineering*, 10th ed., §4.3.2 and §5.2.1). Each one lists the requirements it exercises, and each acceptance criterion is written so a test can check it. The [traceability matrix](traceability.md) maps every requirement to these use cases.

## 1. Actors

| Actor | Kind | Description |
|---|---|---|
| Visitor | Primary, human | Anyone using the app without signing in |
| Customer | Primary, human | A signed-in visitor with the customer role (personas P-C1 to P-C3) |
| Kitchen staff | Primary, human | Staff account of one stall (P-K1) |
| Stall owner | Primary, human | Owner account of one stall in the hawker centre (P-R1) |
| Administrator | Primary, human | Hawker centre administrator (P-A1) |
| Delivery provider | Secondary, system | Sends Picked up, On the way and Delivered events; simulated in release 1 |
| Clock | Secondary, system | Drives opening hours, rating window and simulated delivery timing |

A Customer is a specialised Visitor: everything a Visitor can do, a Customer can do too.

## 2. Use case diagram

```mermaid
flowchart LR
  Visitor([Visitor])
  Customer([Customer])
  Kitchen([Kitchen staff])
  Owner([Stall owner])
  Admin([Administrator])
  Provider([Delivery provider])
  Customer -. specialises .-> Visitor
  subgraph FOS[Food Ordering System]
    UC01((UC-01 Register and sign in))
    UC02((UC-02 Browse and search stalls))
    UC03((UC-03 View menu and customise item))
    UC04((UC-04 Manage cart))
    UC05((UC-05 Check out and pay))
    UC06((UC-06 Track order))
    UC07((UC-07 Cancel order))
    UC08((UC-08 View history and reorder))
    UC09((UC-09 Manage delivery addresses))
    UC10((UC-10 Process incoming orders))
    UC11((UC-11 Manage menu, hours and staff))
    UC12((UC-12 Manage stalls))
    UC13((UC-13 Rate delivered order))
    UC14((UC-14 Delete account))
    UC15((UC-15 Set up the hawker centre))
  end
  Visitor --- UC01
  Visitor --- UC02
  Visitor --- UC03
  Customer --- UC04
  Customer --- UC05
  Customer --- UC06
  Customer --- UC07
  Customer --- UC08
  Customer --- UC09
  Customer --- UC13
  Customer --- UC14
  Kitchen --- UC10
  Owner --- UC11
  Owner --- UC10
  Admin --- UC12
  Visitor --- UC15
  Provider --- UC06
  UC05 -. includes .-> UC04
  UC07 -. extends .-> UC06
  UC08 -. includes .-> UC04
```

## 3. Use case summary

| ID | Name | Primary actor | Requirements | Release |
|---|---|---|---|---|
| UC-01 | Register and sign in | Visitor | FR01, NFR04, NFR05 | v0.4.0 |
| UC-02 | Browse and search stalls | Visitor | FR02, FR07, NFR01, NFR13 | v0.3.0 |
| UC-03 | View menu and customise item | Visitor | FR03, FR13, NFR02, NFR10 | v0.3.0, v0.5.0 |
| UC-04 | Manage cart | Customer | FR04, FR08, FR13, NFR06 | v0.5.0 |
| UC-05 | Check out and pay | Customer | FR05, FR09, FR11, NFR04 | v0.5.0 |
| UC-06 | Track order | Customer | FR06, FR15, NFR11 | v0.6.0 |
| UC-07 | Cancel order | Customer | FR12 | v0.6.0 |
| UC-08 | View history and reorder | Customer | FR10 | v0.6.0 |
| UC-09 | Manage delivery addresses | Customer | FR11 | v0.4.0 |
| UC-10 | Process incoming orders | Kitchen staff | FR14, FR15, NFR11, NFR12 | v0.6.0 |
| UC-11 | Manage menu, hours and staff | Stall owner | FR16, FR17, FR20, NFR12 | v1.0.0 |
| UC-12 | Manage stalls | Administrator | FR18, NFR12 | v1.0.0 |
| UC-13 | Rate delivered order | Customer | FR19 | v1.0.0 |
| UC-14 | Delete account | Customer | NFR05 | v0.4.0 |
| UC-15 | Set up the hawker centre | Visitor | FR21, NFR04 | v0.4.0 |

NFR03 (accessibility) and NFR07 (portability) apply to every use case: each flow below must be completable by keyboard alone and at 360 px width.

## 4. Use case descriptions

Each description follows the tabular form Sommerville uses (Figure 5.4): actors, description, data, stimulus, response, and comments, extended with preconditions, flows and acceptance criteria.

### UC-01 Register and sign in

| | |
|---|---|
| Actors | Visitor (primary) |
| Requirements | FR01, NFR04, NFR05 |
| Preconditions | The visitor is not signed in. |
| Trigger | The visitor chooses Sign in, or tries an action that needs an account (checkout, addresses, history). |
| Postconditions | A session exists for the customer; the cart built before signing in is kept. |

**Main flow (register)**

1. The visitor chooses Create account.
2. The system shows a form for display name, email address and password.
3. The visitor fills it in and submits.
4. The system validates the fields, stores the password only as a salted hash, creates the account with the customer role and signs the customer in.
5. The system returns the customer to where they were.

**Alternative flows**

- 1a. Sign in: the visitor enters email and password; the system checks them and creates a session.
- 4a. Email already registered: the system refuses with a message that does not say whether the account exists, and offers sign in.
- 4b. Password shorter than 8 characters: the system shows an inline message and keeps the other fields.
- 1a.1 Wrong password: the system refuses without creating a session and without saying which field was wrong.

**Acceptance criteria**

- [ ] AC-01.1 A valid registration creates an account and signs the customer in (FR01).
- [ ] AC-01.2 Registering with a known email shows a neutral message (FR01).
- [ ] AC-01.3 Storage holds no plain-text password after registration (NFR04).
- [ ] AC-01.4 A cart built as a visitor is still there after signing in.
- [ ] AC-01.5 The form asks only for name, email and password (NFR05).

### UC-02 Browse and search stalls

| | |
|---|---|
| Actors | Visitor (primary) |
| Requirements | FR02, FR07, NFR01, NFR13 |
| Preconditions | None. |
| Trigger | The visitor opens the app. |
| Postconditions | The visitor has a filtered, ordered list or has opened a stall (UC-03). |

**Main flow**

1. The system shows open stalls ordered by average rating, then rating count, then name; closed or paused ones follow and cannot be ordered from.
2. The visitor types a dish, stall or cuisine into search.
3. The system narrows the list as they type, keeping the rating order.
4. The visitor adds a cuisine or dietary filter (halal, vegetarian).
5. The visitor opens a stall (UC-03).

**Alternative flows**

- 3a. Nothing matches: the system shows an empty state with a Clear filters action.
- 1a. Offline after a previous visit: the system shows the cached list and an offline banner (NFR13).

**Acceptance criteria**

- [ ] AC-02.1 The first listed stall has the highest average rating among open stalls (FR02).
- [ ] AC-02.2 Searching "nasi" lists only stalls with a matching name, cuisine or dish, accent and case insensitive (FR07).
- [ ] AC-02.3 Results update within 100 ms for 200 stalls (FR07).
- [ ] AC-02.4 The home view reaches LCP within 2.5 s on the mobile test profile (NFR01).
- [ ] AC-02.5 With the network off after one visit, the list still loads with an offline banner (NFR13).

### UC-03 View menu and customise item

| | |
|---|---|
| Actors | Visitor (primary) |
| Requirements | FR03, FR13, NFR02, NFR10 |
| Preconditions | The stall is listed (UC-02). |
| Trigger | The visitor opens a stall. |
| Postconditions | An item with valid options is ready to add to the cart (UC-04). |

**Main flow**

1. The system shows the menu grouped by section with name, description, price in RM, dietary tags and availability.
2. The visitor selects an item.
3. The system opens the item with its option groups (for example Size: required, choose 1; Add-ons: optional, up to 3) and the running price.
4. The visitor chooses options; the price updates with each choice.
5. The visitor chooses Add to cart; the system checks every group is satisfied and continues with UC-04.

**Alternative flows**

- 2a. The item is sold out: it is shown as unavailable and cannot be opened for adding.
- 5a. A required group is empty: the Add button stays disabled and the group is marked.
- 5b. The visitor is not signed in: the item is still added; sign in is asked for at checkout (UC-05).

**Acceptance criteria**

- [ ] AC-03.1 Prices show as RM with two decimals, for example RM 12.90 (FR03, NFR10).
- [ ] AC-03.2 Sold-out items cannot be added (FR03).
- [ ] AC-03.3 An item with an unsatisfied required group cannot be added (FR13).
- [ ] AC-03.4 The shown price equals base price plus chosen price changes, computed in sen (FR13, NFR10).
- [ ] AC-03.5 Opening and closing the item sheet animates only transform and opacity, and only fades with reduced motion set (NFR02, NFR03).

### UC-04 Manage cart

| | |
|---|---|
| Actors | Customer (primary) |
| Requirements | FR04, FR08, FR13, NFR06 |
| Preconditions | An item with valid options was chosen (UC-03), or the cart already has lines. |
| Trigger | The customer adds an item or opens the cart. |
| Postconditions | The cart holds the intended lines and is saved on the device. |

**Main flow**

1. The system adds the item as a cart line with quantity 1, or increases the quantity of an identical line (same item, same options).
2. The system updates the cart count and subtotal at once.
3. The customer opens the cart, changes quantities (1 to 20), removes lines and adds a note of up to 140 characters per line.
4. The system recalculates the subtotal after every change and saves the cart on the device.

**Alternative flows**

- 1a. The item is from another stall: the system asks to replace the cart; confirming replaces it, cancelling leaves it as it was.
- 3a. Quantity set to 0: the line is removed.
- 4a. The saved cart is unreadable on reload: the system starts an empty cart without an error screen (NFR06).

**Acceptance criteria**

- [ ] AC-04.1 Adding an identical item increases quantity instead of adding a line (FR04, FR13).
- [ ] AC-04.2 Quantities outside 1 to 20, including a merged line over 20, are rejected by the order engine and the cart is unchanged (FR04).
- [ ] AC-04.3 Adding from a second stall asks for confirmation (FR04).
- [ ] AC-04.4 A note over 140 characters is rejected (FR08).
- [ ] AC-04.5 Reloading restores the same cart; corrupt stored data gives an empty cart (FR08, NFR06).

### UC-05 Check out and pay

| | |
|---|---|
| Actors | Customer (primary) |
| Requirements | FR05, FR09, FR11, NFR04 |
| Preconditions | The cart is not empty; the stall is open. |
| Trigger | The customer chooses Checkout. |
| Postconditions | An order with status Placed exists, the cart is empty, and the kitchen queue shows the order (UC-10). |

**Main flow**

1. The system asks the customer to sign in if needed (UC-01).
2. The system preselects the default delivery address.
3. The system shows the fee breakdown: subtotal, delivery fee, service fee and total.
4. The customer chooses cash on delivery or simulated card.
5. The customer places the order.
6. The system records the order with items, options, prices, fees, total, address and time, empties the cart, and shows the order number and estimated delivery time.

**Alternative flows**

- 2a. No saved address: the customer adds one (UC-09) before continuing.
- 4a. Simulated card: the customer enters card details; the system checks the format (Luhn, future expiry) only, and keeps nothing.
- 5a. The stall closed or paused while the customer was checking out: the system refuses and keeps the cart.
- 5b. Offline: the system refuses with a message and keeps the cart (NFR13).

**Acceptance criteria**

- [ ] AC-05.1 Place order is disabled with an empty cart or no address (FR05).
- [ ] AC-05.2 Total equals subtotal plus delivery fee plus service fee, in sen, computed by the order engine (FR05, NFR10).
- [ ] AC-05.3 A card number failing the Luhn check is rejected inline (FR09).
- [ ] AC-05.4 No card number, expiry or CVV is found in storage or logs afterwards (FR09, NFR04).
- [ ] AC-05.5 After placing, an order number and estimate are shown and the cart is empty (FR05).

### UC-06 Track order

| | |
|---|---|
| Actors | Customer (primary); Delivery provider, Kitchen staff (secondary, through UC-10) |
| Requirements | FR06, FR15, NFR11 |
| Preconditions | The customer has placed an order (UC-05). |
| Trigger | Order placed, or the customer opens the order. |
| Postconditions | The customer sees the latest status and estimate. |

**Main flow**

1. The system shows a timeline: Placed, Accepted, Preparing, Ready, Picked up, On the way, Delivered.
2. Kitchen staff accept the order and move it through Preparing and Ready (UC-10); each step appears in the timeline with its time.
3. The delivery provider sends Picked up, On the way and Delivered.
4. The system recalculates the estimated arrival after each event.
5. On Delivered, the system offers a rating (UC-13).

**Alternative flows**

- 2a. The kitchen rejects the order: the timeline ends in Rejected with the reason.
- 2b. The customer cancels while Placed or Accepted (UC-07).

**Acceptance criteria**

- [ ] AC-06.1 Every status reached is shown with its time (FR06).
- [ ] AC-06.2 Statuses never move backwards; invalid transitions are rejected by the order engine (FR06, FR15).
- [ ] AC-06.3 A kitchen status change appears in the customer view within 1 s without refresh (NFR11).
- [ ] AC-06.4 Replacing the simulated provider needs no change to the tracking view (FR06).

### UC-07 Cancel order

| | |
|---|---|
| Actors | Customer (primary) |
| Requirements | FR12 |
| Preconditions | The order status is Placed or Accepted. |
| Trigger | The customer chooses Cancel order in the tracking view. |
| Postconditions | The order is Cancelled; the kitchen queue shows it as cancelled. |

**Main flow**

1. The system asks the customer to confirm.
2. The customer confirms.
3. The system moves the order to Cancelled, stops tracking updates and tells the kitchen.

**Alternative flows**

- 2a. The kitchen moved the order to Preparing before confirmation: the system refuses and explains why.

**Acceptance criteria**

- [ ] AC-07.1 Cancel is offered only while Placed or Accepted (FR12).
- [ ] AC-07.2 The order engine rejects cancellation from Preparing or later (FR12).
- [ ] AC-07.3 A cancelled order shows as cancelled in the kitchen queue within 1 s (NFR11).

### UC-08 View history and reorder

| | |
|---|---|
| Actors | Customer (primary) |
| Requirements | FR10 |
| Preconditions | The customer is signed in. |
| Trigger | The customer opens Orders. |
| Postconditions | The cart may hold a copy of a past order. |

**Main flow**

1. The system lists past orders newest first with date, stall, items, total and final status.
2. The customer chooses Reorder on one order.
3. The system copies the items and options into the cart (UC-04) and opens the cart.

**Alternative flows**

- 3a. Some items are sold out or no longer exist: they are skipped and the customer is told which.
- 3b. The cart holds items from another stall: the replace confirmation of UC-04 applies.

**Acceptance criteria**

- [ ] AC-08.1 Orders are listed newest first (FR10).
- [ ] AC-08.2 Reorder skips unavailable items and names them (FR10).

### UC-09 Manage delivery addresses

| | |
|---|---|
| Actors | Customer (primary) |
| Requirements | FR11 |
| Preconditions | The customer is signed in. |
| Trigger | The customer opens Addresses, or checkout needs an address. |
| Postconditions | The customer has at least one valid address and one default. |

**Main flow**

1. The customer adds an address with label, address line, postcode and city.
2. The system validates it and saves it; the first address becomes the default.
3. The customer can edit, remove or set another default.

**Alternative flows**

- 2a. Postcode not five digits: inline error, nothing saved.
- 3a. The default is removed: the most recently added remaining address becomes the default.

**Acceptance criteria**

- [ ] AC-09.1 A postcode that is not five digits is rejected (FR11).
- [ ] AC-09.2 The default address is preselected at checkout (FR11).

### UC-10 Process incoming orders

| | |
|---|---|
| Actors | Kitchen staff (primary); Stall owner |
| Requirements | FR14, FR15, NFR11, NFR12 |
| Preconditions | The user is signed in with the kitchen staff or stall owner role for this stall. |
| Trigger | A customer places an order (UC-05). |
| Postconditions | The order has moved to Accepted and on through Preparing and Ready, or to Rejected. |

**Main flow**

1. The system adds the order to the New column of the queue and raises an alert.
2. Kitchen staff open the order and see items, options, notes and time since placing.
3. Staff accept it; the order moves to the Accepted group.
4. Staff start it, moving it to Preparing, then mark it Ready, with one action each.
5. The system time-stamps each change and sends it to the customer (UC-06).

**Alternative flows**

- 3a. Staff reject it with one of the reasons sold out, too busy, closing soon or cannot deliver to the address; the order moves to Rejected.
- 1a. The customer cancels before acceptance: the order shows as Cancelled and leaves the New column.

**Acceptance criteria**

- [ ] AC-10.1 A new order appears in the queue within 1 s without refresh (FR14, NFR11).
- [ ] AC-10.2 Only orders for the staff member's stall appear (FR14, NFR12).
- [ ] AC-10.3 Rejection cannot be submitted without a reason (FR14).
- [ ] AC-10.4 Each status change takes one action and cannot skip a status (FR15).
- [ ] AC-10.5 The queue shows four groups, New, Accepted, Preparing and Ready; an accepted order waits in Accepted until started (FR14).

### UC-11 Manage menu, hours and staff

| | |
|---|---|
| Actors | Stall owner (primary) |
| Requirements | FR16, FR17, FR20, NFR12 |
| Preconditions | Signed in as owner of the stall. |
| Trigger | The owner opens Menu, Staff or Settings. |
| Postconditions | The customer menu and listing reflect the change. |

**Main flow**

1. The owner edits sections, items, option groups and prices, or toggles an item sold out.
2. The system validates and saves; customers see the change at once.
3. The owner sets weekly opening hours and average preparation time, or pauses new orders.
4. The owner adds or removes kitchen staff accounts for the stall.

**Alternative flows**

- 2a. Price outside RM 0.00 to RM 999.99: rejected.
- 3a. Pause: new orders are refused at once; existing orders continue.

**Acceptance criteria**

- [ ] AC-11.1 Sold out disables the item in the customer menu without reload (FR16).
- [ ] AC-11.2 A price change leaves totals of earlier orders unchanged (FR16).
- [ ] AC-11.3 Outside opening hours the stall shows as closed (FR17).
- [ ] AC-11.4 A customer or kitchen staff account cannot open these screens (NFR12, FR20).
- [ ] AC-11.5 A staff account the owner creates sees only this stall's queue; a removed one can no longer sign in (FR20).

### UC-12 Manage stalls

| | |
|---|---|
| Actors | Administrator (primary) |
| Requirements | FR18, NFR12 |
| Preconditions | Signed in as administrator. |
| Trigger | The administrator opens Stalls. |
| Postconditions | The stall is created, suspended or reinstated. |

**Main flow**

1. The administrator creates a stall with name, cuisine, delivery fee and an owner account.
2. The system saves it; it appears to customers once it has an available item.
3. The administrator suspends a stall; the system hides it and refuses new orders.

**Alternative flows**

- 3a. Reinstate: the stall is listed again.

**Acceptance criteria**

- [ ] AC-12.1 A suspended stall is hidden from customers at once (FR18).
- [ ] AC-12.2 Only administrators can reach the screens or call these actions (NFR12).

### UC-13 Rate delivered order

| | |
|---|---|
| Actors | Customer (primary) |
| Requirements | FR19 |
| Preconditions | The order is Delivered, not yet rated, and reached Delivered no more than 7 days (604 800 seconds) ago. |
| Trigger | Delivery, or the customer opens the order. |
| Postconditions | The stall's average rating and count include the rating. |

**Main flow**

1. The system asks for 1 to 5 stars.
2. The customer chooses a rating and submits.
3. The system records it once and updates the stall's average and count.

**Acceptance criteria**

- [ ] AC-13.1 Only Delivered orders can be rated, once (FR19).
- [ ] AC-13.2 The stall's ranking in UC-02 uses the new average (FR02, FR19).

### UC-14 Delete account

| | |
|---|---|
| Actors | Customer (primary) |
| Requirements | NFR05 |
| Preconditions | Signed in. |
| Trigger | The customer chooses Delete account in Profile. |
| Postconditions | The account, credentials, addresses and cart are removed; past orders stay for the stalls, anonymised. |

**Main flow**

1. The system explains what will be deleted and asks for confirmation.
2. The customer confirms.
3. The system deletes the account, credentials, addresses and cart, marks the customer's past orders as placed by "Deleted customer" with no name, email or address, and signs out.

**Acceptance criteria**

- [ ] AC-14.1 After deletion, storage holds no account, credential, address or cart for the customer (NFR05).
- [ ] AC-14.2 Past orders remain for the stall as "Deleted customer" with no personal data (NFR05).

### UC-15 Set up the hawker centre

| | |
|---|---|
| Actors | Visitor (primary), who becomes the Administrator |
| Requirements | FR21, FR18, NFR04 |
| Preconditions | No administrator account exists in this browser. |
| Trigger | The visitor opens the app. |
| Postconditions | The browser holds either a new centre with one administrator, or the sample centre with one account per role. |

**Main flow (set up your centre)**

1. The system shows the set-up screen with Set up your centre and Load sample centre.
2. The visitor chooses Set up your centre and enters name, email address and password.
3. The system creates the administrator account, stores the password only as a salted hash and signs the administrator in.
4. The administrator creates stalls and assigns each stall's owner with a temporary password (UC-12).
5. Each owner signs in, sets a new password and creates kitchen staff accounts with temporary passwords (UC-11); each staff member sets a new password at first sign-in.

**Alternative flows**

- 2a. Load sample centre: the system creates sample stalls, menus and one account per role, signs nobody in, and shows the sample logins on the sign-in screen.
- 2b. An administrator already exists (for example another tab finished set-up first): the system refuses and shows sign in.
- 6a. Later, the administrator removes the sample centre: the system deletes all sample data and shows the set-up screen again.

**Acceptance criteria**

- [ ] AC-15.1 With no administrator, the set-up screen appears with both choices (FR21).
- [ ] AC-15.2 A second attempt to create the first administrator is refused (FR21).
- [ ] AC-15.3 The sample centre has at least three stalls, at least one account per role, and an owner and a kitchen staff account for at least two stalls; its logins are shown on sign-in (FR21).
- [ ] AC-15.4 Sample data never appears in a different browser (FR21, NFR04).
- [ ] AC-15.5 An owner with a temporary password must set a new one before anything else (FR18).
- [ ] AC-15.6 Removing the sample centre deletes all sample data and shows the set-up screen (FR21).
