# Software Requirements Specification: Food Ordering System

Part of the [Food Ordering System requirements](README.md). The structure follows the requirements document outline in Sommerville, *Software Engineering*, 10th ed., §4.4 (Figure 4.17), which is based on IEEE 830. Section 6 is generated from [`requirements.yml`](requirements.yml); every other section is written by hand.

## 1. Preface

**Readers.** Customers' and stalls' representatives (sections 2 and 4), the development team (all), testers (sections 6 and 7 with the [use cases](use-cases.md)), and the course assessors (all, with the [traceability matrix](traceability.md)).

**Version history**

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-20 | Baseline of FR01-FR12 and NFR01-NFR10 from the original six requirement issues and elicitation |
| 1.1.0 | 2026-12-20 | Item customisation, kitchen, stall and administration side, ratings, event timeliness, role-based access, offline start (FR13-FR19, NFR11-NFR13); use cases; elicitation labelled as assumed |
| 1.2.0 | 2026-12-20 | Reference device defined (NFR01, NFR02); service fee rule (FR05, CR-01); single delivery zone (AS-03); full SRS, validation and traceability |
| 1.3.0 | 2026-12-20 | Product scope set as a hawker centre: restaurants become stalls of one centre (CR-03); rejection reasons (FR14); stall staff accounts (FR20) |
| 1.4.0 | 2026-12-20 | Review fixes: merged cart line limit (FR04), no rounding of flat fees (FR05), next default address (FR11), 7-day rating window in seconds (FR19), anonymised orders after account deletion (NFR05) |
| 1.5.0 | 2026-12-20 | QA review: service fee setting (FR18), frame-time criterion (NFR02), test identifiers synced with the test plan |
| 1.6.0 | 2026-12-20 | Kitchen queue groups New, Accepted, Preparing, Ready (FR14, CR-04) |
| 1.7.0 | 2026-12-20 | First-run set-up and sample centre (FR21, CR-05); temporary owner and staff passwords (FR18, FR20); password storage for temporary and sample accounts (NFR04); assumption AS-05 |
| 1.8.0 | 2026-12-20 | Hosting moved from GitHub Pages to a free static host, Vercel (NFR09, NFR13, CR-06) |
| 1.9.0 | 2026-12-22 | Assumption AS-06 closed: the sample centre loads only from the first-run set-up screen (CR-07) |
| 1.10.0 | 2026-12-23 | English and Bahasa Melayu with a language switch (FR22, NFR14, CR-08) |

The catalogue version in `requirements.yml` always matches the latest row.

## 2. Introduction

### 2.1 Purpose

The Food Ordering System (FOS) is a delivery app for one hawker centre. Customers order food from any of its stalls and follow the order to their door; each stall receives, prepares and manages its own orders; the centre's administrator controls which stalls are listed. This document states what the system shall do and the qualities it shall have, so that it can be designed, built, tested and accepted against an agreed baseline.

### 2.2 Scope

In scope for release 1 (v1.0.0):

- The whole interface in English and Bahasa Melayu, with a language switch on every screen (FR22, NFR14).
- Customer web app: browse and search stalls, view menus, customise items, cart, checkout with cash on delivery or a simulated card, live order tracking, cancellation, history and reorder, addresses, ratings, account deletion.
- Kitchen view: order queue, accept or reject, status updates.
- Stall owner view: menu, availability, prices, opening hours, preparation time, kitchen staff accounts.
- Administrator view: create, suspend and reinstate stalls.

Out of scope for release 1: see the won't-have list in [elicitation.md](elicitation.md#5-out-of-scope-for-release-1-wont-have).

### 2.3 Business context

The system is a student project at the School of Computing and Informatics, built with no budget. It must show a disciplined software and requirements engineering process (stakeholder SH-08) and run with no paid service (NFR09).

### 2.4 References

1. I. Sommerville, *Software Engineering*, 10th ed., Pearson, 2016, chapters 4 and 5.
2. IEEE Std 830-1998, *Recommended Practice for Software Requirements Specifications*.
3. W3C, *Web Content Accessibility Guidelines (WCAG) 2.2*, 2023.
4. OWASP, *Application Security Verification Standard 4.0.3*, 2021.
5. *Personal Data Protection Act 2010* (Act 709), Malaysia.
6. Google, *Web Vitals* thresholds (LCP, INP), web.dev.

## 3. Glossary

| Term | Meaning |
|---|---|
| Hawker centre | One food centre with many independent stalls; the whole of release 1 serves one centre |
| Stall | One food vendor in the hawker centre, with its own menu, kitchen staff and owner |
| Cart | The list of items a customer intends to order from one stall |
| Cart line | One item with one set of chosen options and a quantity |
| Option group | A set of choices for an item, such as Size or Add-ons, with a minimum and maximum number of choices |
| Order | A placed cart with address, fees and status history |
| Order engine | The Rust component, compiled to WebAssembly, that prices carts and enforces the order state machine |
| Order event | A change to an order: placed, accepted, rejected, status change, cancelled |
| Status | One state of the order state machine (section 7.2) |
| Delivery provider | The interface that reports Picked up, On the way and Delivered; simulated in release 1 |
| Sen | One hundredth of a Malaysian ringgit; all money is stored and added in sen |
| MoSCoW | Prioritisation: must, should, could, won't have this time |
| Fit criterion | A measurable condition that shows a requirement is met |
| Persona | An imagined, realistic user standing for a stakeholder group ([stakeholders.md](stakeholders.md#2-personas)) |
| Assumed session | A persona-based elicitation session (C1-C3, K1, R1, A1, P1, W1), not an interview with a real user |
| Reference device profile | Lighthouse mobile emulation: Moto G Power class device, 4x CPU slowdown, simulated slow 4G |
| LCP, INP | Largest Contentful Paint and Interaction to Next Paint, Google's Core Web Vitals |

## 4. User requirements definition

User requirements are written in natural language for customers, stall staff and assessors. Each requirement in section 6 opens with its user requirement; this section summarises them by stakeholder.

| Stakeholder | They need to | Requirements |
|---|---|---|
| Visitor | Browse stalls and menus without an account | FR02, FR03, FR07 |
| Customer | Have an account that keeps addresses and orders | FR01, FR11, NFR05 |
| Customer | Choose and customise food and fix the cart before paying | FR04, FR08, FR13 |
| Customer | Pay and get a confirmation with an arrival estimate | FR05, FR09 |
| Customer | Know where the order is until it arrives, and cancel early mistakes | FR06, FR12, NFR11 |
| Customer | Repeat and rate past orders | FR10, FR19 |
| Kitchen staff | Never miss an order and update it in one action | FR14, FR15, NFR11 |
| Stall owner | Keep the menu, prices and hours correct, and give staff their own sign-in | FR16, FR17, FR20 |
| Administrator | Control which stalls are listed | FR18 |
| Everyone | The app in English or Bahasa Melayu | FR22, NFR14 |
| Everyone | A fast, smooth, accessible, safe app on phone and laptop | NFR01-NFR04, NFR06, NFR07, NFR10, NFR12, NFR13 |
| Development team, assessors | A cheap, maintainable, traceable system | NFR08, NFR09 |

## 5. System architecture

This section gives only what the requirements depend on; the architecture itself is specified in `docs/design/` (ADR-0002).

- **Client.** A single-page web app served as static files from a free static host, Vercel (NFR09, ADR-0013).
- **Order engine.** A Rust library compiled to WebAssembly that prices carts in sen, validates options and quantities, enforces the order state machine and checks role permissions (FR04, FR05, FR06, FR13, NFR10, NFR12).
- **Storage.** Browser storage (IndexedDB) for accounts, carts, addresses and orders; passwords hashed with the Web Crypto API (NFR04, NFR05).
- **Order events.** An event bus shared between the customer, kitchen and manager views on the same device, behind the `DeliveryProvider` interface (FR06, FR14, NFR11, conflict CF-04).
- **Optional live mode.** A Rust server behind the same contract may replace browser storage and the simulated provider later without changing the requirements; release 1 does not depend on it.

## 6. System requirements specification

Each requirement has a stable ID that is never reused. Priorities use MoSCoW. A **must** requirement blocks its release. Status values: proposed (written, not yet agreed), baselined (agreed), changed (agreed and then changed through section 9), implemented, verified.

<!-- BEGIN GENERATED: requirements (edit requirements.yml, then run tools/trace.py) -->

### 6.1 Functional requirements

<a id="fr01"></a>

#### FR01 User registration and sign in

**User requirement.** As a customer, I want to create an account and sign in so that my address, cart and orders are kept for me.

**System requirement.** The system shall allow a visitor to register with a display name, email address and password, and shall allow a registered customer to sign in and sign out. Passwords shall never be stored or logged in plain text.

**Rationale.** Orders, addresses and history must belong to an identified customer.

**Fit criteria.**

- Given a new email address, when the visitor submits a valid form, then an account is created and the customer is signed in.
- Given an email address that is already registered, when the visitor submits, then registration is refused with a message that does not reveal account details.
- Given a wrong password, when the customer signs in, then sign in is refused and no session is created.
- Passwords shorter than 8 characters are rejected with an inline message.
- The stored credential is a salted PBKDF2-SHA-256 hash with at least 210000 iterations.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| account | must | Assumed persona sessions (C1, C2); original issue #1 | - | UC-01 | v0.4.0 | baselined |

<a id="fr02"></a>

#### FR02 Stall list ordered by rating

**User requirement.** As a customer, I want to see the stalls I can order from, best rated first, so that I can choose quickly.

**System requirement.** The system shall display the list of stalls ordered by average rating, highest first. Stalls with equal ratings shall be ordered by number of ratings, then by name. Each entry shall show name, cuisine, rating, estimated delivery time and delivery fee.

**Rationale.** In the persona sessions (C1, C3) customers chose stalls mainly by rating and delivery time. Release 1 serves a single delivery zone (assumption AS-03), so every listed stall delivers to every customer.

**Fit criteria.**

- The first stall shown has the highest average rating in the catalogue.
- Ties are broken by rating count (descending) and then by name (ascending).
- Each card shows name, cuisine, rating, delivery time and fee.
- Closed stalls are shown after open ones and cannot be ordered from.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| browse | must | Assumed persona sessions (C1, C3); original issue #2 | - | UC-02 | v0.3.0 | baselined |

<a id="fr03"></a>

#### FR03 View stall menu

**User requirement.** As a customer, I want to open a stall and see its menu so that I know what I can order and what it costs.

**System requirement.** The system shall display the menu of a selected stall grouped by section, showing for each item its name, description, price in MYR, dietary tags and availability.

**Rationale.** A customer cannot order without seeing items and prices.

**Fit criteria.**

- Opening a stall shows all of its available items grouped by section.
- Prices are shown in MYR with two decimal places (for example RM 12.90).
- Unavailable items are visibly marked and cannot be added to the cart.
- Dietary tags (halal, vegetarian, spicy) are shown where they apply.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| browse | must | Assumed persona sessions (C1, C2, C3); original issue #3 | FR02 | UC-03 | v0.3.0 | baselined |

<a id="fr04"></a>

#### FR04 Add items to cart

**User requirement.** As a customer, I want to add dishes to a cart so that I can order several things at once.

**System requirement.** The system shall allow a customer to add an available menu item to the cart with a quantity between 1 and 20. Adding an item identical to an existing line shall merge it into that line, and the merged quantity shall also be between 1 and 20. A cart shall hold items from one stall only; adding an item from another stall shall ask the customer to confirm replacing the cart.

**Rationale.** Single-stall carts keep one courier and one preparation time per order.

**Fit criteria.**

- Adding an item increases the cart count and subtotal immediately.
- Adding the same item again increases its quantity instead of adding a new line.
- Quantities below 1 or above 20 are rejected by the order engine.
- Adding an item whose merged line quantity would exceed 20 is rejected with a quantity out of range error and the cart is left unchanged.
- Adding from a second stall shows a confirmation; confirming replaces the cart, cancelling leaves it unchanged.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| order | must | Assumed persona sessions (C1, C2); original issue #4 | FR03 | UC-04 | v0.5.0 | baselined |

<a id="fr05"></a>

#### FR05 Place order

**User requirement.** As a customer, I want to place my order and get a confirmation so that I know the stall has it.

**System requirement.** The system shall allow a signed-in customer with a non-empty cart and a delivery address to place an order. The order shall record its items, chosen options, prices, delivery fee, service fee, total, address and time, and the system shall show an order number and estimated delivery time. The delivery fee is set per stall; the service fee is a flat amount per order, configurable by the administrator, with a default of RM 0.50. The estimated delivery time is the stall's preparation time (FR17) plus the simulated travel time.

**Rationale.** Placing an order is the main goal of the system.

**Fit criteria.**

- The order button is disabled while the cart is empty or no address is chosen.
- The total equals subtotal plus delivery fee plus service fee, computed by the order engine in integer sen with no rounding step.
- After placing, the cart is emptied and an order number and estimated delivery time are shown.
- A placed order appears in the order history (FR10).
- With default settings the service fee on every order is RM 0.50.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| order | must | Assumed persona sessions (C1, C2, C3); original issue #5 | FR01, FR04, FR09, FR11 | UC-05 | v0.5.0 | changed |

<a id="fr06"></a>

#### FR06 Track order status

**User requirement.** As a customer, I want to follow my order from the kitchen to my door so that I know when it will arrive.

**System requirement.** The system shall show the status of a placed order as it moves through Placed, Accepted, Preparing, Ready, Picked up, On the way and Delivered, or ends in Rejected or Cancelled, with the time of each change and an updated estimated arrival time. Accepted, Preparing and Ready come from the kitchen (FR14, FR15); Picked up, On the way and Delivered come through a DeliveryProvider interface, simulated in release 1.

**Rationale.** Not knowing the arrival time was the most repeated frustration across the customer persona sessions.

**Fit criteria.**

- The tracking view shows the current status and the time each earlier status was reached.
- Status only moves forward along the order state machine; invalid transitions are rejected by the order engine.
- The estimated arrival time is recalculated on each status change.
- Swapping the simulated provider for another DeliveryProvider needs no change to the views.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| tracking | must | Assumed persona sessions (C1, C3); original issue #6 | FR05, FR14, FR15 | UC-06 | v0.6.0 | changed |

<a id="fr07"></a>

#### FR07 Search and filter

**User requirement.** As a customer, I want to search by dish or stall and filter by cuisine and diet so that I find what I feel like eating.

**System requirement.** The system shall filter the stall list by a free-text query matched against stall names, cuisines and dish names, and by cuisine and dietary tag. Results shall keep the rating order of FR02.

**Rationale.** With more than a few stalls, scrolling alone becomes slow.

**Fit criteria.**

- Typing a dish name shows only stalls that serve a dish containing that text (case and accent insensitive).
- Filters can be combined and cleared in one action.
- Results update within 100 ms of the last keystroke for a catalogue of 200 stalls.
- When nothing matches, an empty state offers to clear the filters.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| browse | should | Assumed persona sessions (C2, C3); assumed workshop (W1) | FR02 | UC-02 | v0.3.0 | baselined |

<a id="fr08"></a>

#### FR08 Edit cart

**User requirement.** As a customer, I want to change quantities, remove items and add a note so that my order is exactly right.

**System requirement.** The system shall allow a customer to change the quantity of a cart line, remove a line, clear the cart and add a note of up to 140 characters per line. The cart shall persist on the device across reloads.

**Rationale.** Found missing in the paper prototype walkthrough (P1); customers expect to fix mistakes before paying.

**Fit criteria.**

- Changing a quantity to 0 removes the line.
- Subtotal and total update immediately after every change.
- Notes longer than 140 characters are rejected.
- Reloading the page restores the same cart.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| order | must | Assumed persona sessions (C1, C2); assumed paper prototype walkthrough (P1) | FR04 | UC-04 | v0.5.0 | baselined |

<a id="fr09"></a>

#### FR09 Simulated payment

**User requirement.** As a customer, I want to choose how to pay so that checkout feels complete.

**System requirement.** The system shall let the customer choose cash on delivery or a simulated card payment. The simulated card form shall validate format only (Luhn check, expiry in the future) and shall never store or transmit card data.

**Rationale.** Real payment processing is out of scope for release 1 (see validation V-07); the flow must still be exercised.

**Fit criteria.**

- Cash on delivery places the order without a card form.
- A card number that fails the Luhn check is rejected inline.
- No card number, expiry or CVV is written to storage or logs.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| order | must | Requirements validation (realism check V-07) | FR04 | UC-05 | v0.5.0 | baselined |

<a id="fr10"></a>

#### FR10 Order history and reorder

**User requirement.** As a customer, I want to see past orders and order the same thing again so that repeat orders take seconds.

**System requirement.** The system shall list a customer's past orders, newest first, with date, stall, items, total and final status, and shall allow the customer to copy a past order into the cart.

**Rationale.** Persona P-C1 orders the same few meals repeatedly (session C1, C2).

**Fit criteria.**

- Orders appear newest first.
- Reorder fills the cart with the same items; unavailable items are skipped and the customer is told which.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| tracking | should | Assumed persona session (C2) | FR05 | UC-08 | v0.6.0 | baselined |

<a id="fr11"></a>

#### FR11 Delivery addresses

**User requirement.** As a customer, I want to save delivery addresses so that I do not type them every time.

**System requirement.** The system shall allow a signed-in customer to add, edit, remove and choose a default delivery address with a label, address line, postcode and city. A Malaysian postcode shall have exactly five digits.

**Rationale.** Personas switch between hostel, faculty and home addresses (sessions C1, C3).

**Fit criteria.**

- A postcode that is not five digits is rejected inline.
- The default address is preselected at checkout.
- Removing the default address makes the most recently added remaining address the default.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| account | must | Assumed persona sessions (C1, C3) | FR01 | UC-09 | v0.4.0 | baselined |

<a id="fr12"></a>

#### FR12 Cancel order

**User requirement.** As a customer, I want to cancel an order I placed by mistake before the kitchen starts on it.

**System requirement.** The system shall allow a customer to cancel an order while its status is Placed or Accepted. Once preparation starts, cancellation shall be refused.

**Rationale.** The stall owner persona (R1) accepts cancellation only before food is prepared (conflict CF-01).

**Fit criteria.**

- The cancel button is shown only while the order is Placed or Accepted.
- Cancelling moves the order to Cancelled and stops tracking updates.
- The order engine rejects cancellation from Preparing or any later status.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| tracking | could | Assumed persona session (R1) | FR06 | UC-07 | v0.6.0 | baselined |

<a id="fr13"></a>

#### FR13 Customise a menu item

**User requirement.** As a customer, I want to choose a size, add-ons and options for a dish so that I get it the way I like.

**System requirement.** The system shall let a stall define option groups for a menu item (for example size, add-ons, spice level), each with a minimum and maximum number of choices and a price change per choice in sen. Before an item is added to the cart, the customer shall choose options that satisfy every group, and the line price shall be the base price plus the chosen price changes.

**Rationale.** Persona P-C2 changes size and add-ons on most dishes; without options, notes become free-text instructions kitchens miss.

**Fit criteria.**

- An item with a required group cannot be added until a choice is made in that group.
- Choosing more options than the group maximum is prevented in the view and rejected by the order engine.
- The line price equals base price plus the sum of the chosen price changes, in integer sen.
- The same item with different options appears as separate cart lines; the same item with identical options increases quantity.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| order | must | Assumed persona session (C2) | FR03, FR04 | UC-03, UC-04 | v0.5.0 | proposed |

<a id="fr14"></a>

#### FR14 Kitchen order queue

**User requirement.** As kitchen staff, I want new orders to appear in a queue the moment they are placed so that I never miss one.

**System requirement.** The system shall show kitchen staff of a stall a queue of that stall's orders grouped by status (New, Accepted, Preparing, Ready), oldest first, with items, chosen options, notes and time since placing. A new order shall raise a visible alert and an optional sound. Staff shall accept or reject a New order; rejection requires one of the reasons sold out, too busy, closing soon or cannot deliver to the address, and moves the order to Rejected.

**Rationale.** A missed order is lost revenue and a cancelled customer (session K1).

**Fit criteria.**

- An order placed in the customer view appears in the kitchen queue of the same stall without a manual refresh (timing in NFR11).
- Orders of other stalls never appear in the queue.
- Accepting moves the order to Accepted; rejecting without a reason is not possible.
- A rejected order shows the rejection reason in the customer tracking view.
- An accepted order stays in the Accepted group until staff start it, then moves to Preparing; accepting and starting are separate actions.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| kitchen | must | Assumed persona session (K1) | FR05, NFR12 | UC-10 | v0.6.0 | changed |

<a id="fr15"></a>

#### FR15 Kitchen status updates

**User requirement.** As kitchen staff, I want to move an order to Preparing and Ready with one tap so that the customer knows where it is.

**System requirement.** The system shall let kitchen staff move an accepted order to Preparing and then to Ready for pick-up with a single action each. Each change shall be time-stamped, shall follow the order state machine of FR06, and shall be shown in the customer tracking view.

**Rationale.** Kitchen events are the only honest source for the first half of the tracking timeline (FR06).

**Fit criteria.**

- Each status change takes one tap or one key press from the queue.
- A transition that skips a status or goes backwards is rejected by the order engine.
- The customer tracking view shows the new status and its time (timing in NFR11).

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| kitchen | must | Assumed persona session (K1) | FR14 | UC-10, UC-06 | v0.6.0 | proposed |

<a id="fr16"></a>

#### FR16 Menu and availability management

**User requirement.** As a stall owner, I want to edit my menu, prices and option groups and mark items sold out so that customers only order what I can make.

**System requirement.** The system shall let a stall owner add, edit and remove menu sections, items and option groups, change prices, and toggle an item between available and sold out. Changes shall apply to the customer menu at once and shall not change the price of items already in a placed order.

**Rationale.** Ingredients run out during service; a stale menu produces rejected orders (session R1).

**Fit criteria.**

- Marking an item sold out disables it in the customer menu without a reload.
- A price change does not alter the total of orders placed before the change.
- A price below RM 0.00 or above RM 999.99 is rejected.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| stall | should | Assumed persona session (R1) | FR03, FR13, NFR12 | UC-11 | v1.0.0 | proposed |

<a id="fr17"></a>

#### FR17 Opening hours and preparation time

**User requirement.** As a stall owner, I want to set my opening hours and usual preparation time so that customers see when I am open and how long food takes.

**System requirement.** The system shall let a stall owner set weekly opening hours, pause new orders temporarily, and set an average preparation time in minutes. A stall outside its hours or paused shall be shown as closed (FR02), and the preparation time shall be used in the estimated delivery time (FR05, FR06).

**Rationale.** Orders placed while the kitchen is closed are always rejected (session R1).

**Fit criteria.**

- Outside the opening hours, the stall is listed as closed and its items cannot be added to the cart.
- Pausing takes effect for new orders immediately; orders already placed are unaffected.
- Changing preparation time changes the estimate shown for new orders.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| stall | should | Assumed persona session (R1) | FR02, NFR12 | UC-11 | v1.0.0 | proposed |

<a id="fr18"></a>

#### FR18 Stall administration

**User requirement.** As a hawker centre administrator, I want to add stalls and suspend them so that the catalogue stays trustworthy.

**System requirement.** The system shall let a hawker centre administrator create a stall in the hawker centre with its name, cuisine and delivery fee, assign the stall's owner account with a temporary password, suspend or reinstate a stall, and set the flat service fee charged on every order (FR05). A suspended stall shall not appear to customers and shall accept no new orders. An owner signing in with a temporary password shall set a new password before doing anything else.

**Rationale.** Someone must control which stalls customers can order from (session A1).

**Fit criteria.**

- A newly created stall appears in the customer list once it has at least one available item.
- Suspending hides the stall from customers at once; its owner can still sign in and see past orders.
- Only an administrator can reach these screens (NFR12).
- Changing the service fee applies to orders placed afterwards; earlier orders keep the fee they were placed with.
- A stall owner who signs in with a temporary password must set a new password before reaching any other screen.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| administration | could | Assumed persona session (A1) | FR02, NFR12 | UC-12 | v1.0.0 | changed |

<a id="fr19"></a>

#### FR19 Rate a delivered order

**User requirement.** As a customer, I want to rate an order after it arrives so that good stalls rise to the top.

**System requirement.** The system shall let a customer give a delivered order a rating from 1 to 5 stars, once, within 7 days (604 800 seconds) of the time the order reached Delivered. The stall's average rating and rating count used by FR02 shall include the new rating.

**Rationale.** FR02 ranks by rating; ratings need a source tied to real orders.

**Fit criteria.**

- Only orders with status Delivered can be rated, and only once.
- A rating exactly 7 days after delivery is accepted; one at 7 days and 1 second is refused.
- After rating, the stall's average and count change accordingly.
- A rating outside 1 to 5 is rejected by the order engine.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| tracking | should | Assumed persona session (C1) | FR02, FR06 | UC-13 | v1.0.0 | proposed |

<a id="fr20"></a>

#### FR20 Stall staff accounts

**User requirement.** As a stall owner, I want to give my kitchen staff their own sign-in so that they can run the order queue without my account.

**System requirement.** The system shall let a stall owner create, list and remove kitchen staff accounts for their own stall, each created with a temporary password. A new staff account shall have the kitchen staff role for that stall only, shall set a new password at first sign-in before doing anything else, and removing it shall end its sessions.

**Rationale.** Owners share one tablet across shifts and must not hand out their own password (sessions R1, K1).

**Fit criteria.**

- A staff account created by the owner of stall A sees only stall A's queue.
- A staff account cannot reach menu, settings or staff screens.
- After removal, the staff account can no longer sign in and any open session is signed out.
- A kitchen staff member who signs in with a temporary password must set a new password before reaching any other screen.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| stall | should | Assumed persona sessions (R1, K1) | FR18, NFR12 | UC-11 | v1.0.0 | changed |

<a id="fr21"></a>

#### FR21 First-run set-up and sample centre

**User requirement.** As the person opening the app for the first time, I want to set up my hawker centre or try a ready-made sample so that I can start using the app without a server.

**System requirement.** When no administrator account exists in the browser, the system shall show a set-up screen offering two choices. "Set up your centre" shall create the first administrator account from a name, email address and password, and shall be refused once any administrator exists. "Load sample centre" shall create sample stalls, menus, option groups and at least one account for each role (administrator, stall owner, kitchen staff, customer), with an owner and a kitchen staff account for at least two stalls, in that browser only, and the sign-in screen shall show the sample logins while sample data is loaded. An administrator shall be able to remove the sample centre, which deletes all sample data. Sample data shall contain no real person's details.

**Rationale.** Static hosting has no server to create the first accounts (NFR09); the live site must still be usable by the owner, a lecturer or a visitor (CF-06).

**Fit criteria.**

- In a browser with no administrator, opening the app shows the set-up screen with both choices.
- Set up your centre creates exactly one administrator and signs them in; trying it again once an administrator exists is refused by the order engine.
- Load sample centre creates at least three stalls with menus and at least one account for each role, with an owner and a kitchen staff account for at least two stalls, and the sign-in screen lists the sample logins.
- Sample data loaded in one browser does not appear in another browser or on another device.
- Sample accounts use made-up names and example.com email addresses.
- Sample accounts are not asked to change their password at sign-in.
- The administrator can remove the sample centre, which deletes all sample data and shows the set-up screen again.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| administration | must | Project owner's decision (CR-05); conflict CF-06 | FR01 | UC-15 | v0.4.0 | proposed |

<a id="fr22"></a>

#### FR22 English and Bahasa Melayu

**User requirement.** As a user, I want to use the app in English or Bahasa Melayu and switch between them so that I can read it in the language I am most comfortable with.

**System requirement.** The system shall offer its interface in English and Bahasa Melayu. A language switch shall be reachable from every screen and shall change all interface text at once without reloading the page or losing the current screen, cart or form input. The choice shall be remembered on the device. On a first visit the language shall follow the browser's preferred language (Malay gives Bahasa Melayu, anything else gives English). Names and descriptions that stalls enter, such as stall and dish names, shall be shown as entered and not translated. The hand-written stall tags Tutup, Habis, Baru and Siap are part of the signboard design and stay in Malay in both languages, with an English label for screen readers.

**Rationale.** The project owner asked for the app in Bahasa Melayu as well as English; most customers and stall staff in a Malaysian hawker centre read Malay.

**Fit criteria.**

- The language switch is visible on every screen, and choosing a language changes all interface text without a page reload, except the hand-written stall tags Tutup, Habis, Baru and Siap, which stay in Malay in both languages and carry an English label for screen readers in English.
- Switching language keeps the current screen, the cart and any text already typed into a form.
- After a reload, the app opens in the language last chosen on that device.
- On a first visit with the browser language set to Malay the app opens in Bahasa Melayu; with any other browser language it opens in English.
- Stall names, dish names and descriptions appear exactly as the stall entered them in both languages.
- The page's language attribute matches the chosen language, so screen readers read it with the right voice.
- The build fails if any message key the language switch uses is missing, or empty, in either language file.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| usability | should | Project owner's request (CR-08) | NFR10 | all | v0.5.0 | proposed |

### 6.2 Non-functional requirements

<a id="nfr01"></a>

#### NFR01 Load performance

**User requirement.** The app should open quickly on a phone with mobile data.

**System requirement.** On the reference device profile (Lighthouse mobile: Moto G Power class, 4x CPU slowdown, simulated slow 4G), the home view shall reach Largest Contentful Paint within 2.5 s, and the initial JavaScript shall not exceed 250 KB compressed (WebAssembly loaded separately).

**Rationale.** Core Web Vitals "good" thresholds; students often use mobile data.

**Fit criteria.**

- Lighthouse mobile run in CI reports LCP at or below 2.5 s.
- The build reports initial JavaScript at or below 250 KB gzip.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / efficiency | must | Assumed workshop (W1); assumed persona session (C3, slow mobile data) | - | UC-02, UC-03 | v1.0.0 | baselined |

<a id="nfr02"></a>

#### NFR02 Responsiveness and smooth motion

**User requirement.** Animations should feel smooth and never make the app feel slow.

**System requirement.** Interactions shall respond within 200 ms (Interaction to Next Paint) and animations shall run at 60 frames per second on the reference device profile defined in NFR01, animating only transform and opacity on the main thread.

**Rationale.** Motion is a core part of the experience; janky motion is worse than none.

**Fit criteria.**

- INP at or below 200 ms in the release test run.
- No long task over 50 ms during the main animations in a performance trace.
- At least 95% of frames during the main animations take 16.7 ms or less in a performance trace.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / efficiency | must | Assumed workshop (W1); design direction | - | UC-03, UC-04, UC-06 | v1.0.0 | baselined |

<a id="nfr03"></a>

#### NFR03 Accessibility

**User requirement.** Everyone, including people using a keyboard or a screen reader, should be able to order.

**System requirement.** The client shall meet WCAG 2.2 level AA. All features shall be usable by keyboard alone, and all motion shall be reduced when the user has set prefers-reduced-motion.

**Rationale.** Legal and ethical expectation; also improves usability for everyone.

**Fit criteria.**

- Automated axe checks report no serious or critical violations on every view.
- A full order can be placed using only the keyboard.
- With reduced motion set, no animation moves content more than a fade.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / usability | must | WCAG 2.2 (D3); assumed persona session (C3) | - | all | v1.0.0 | baselined |

<a id="nfr04"></a>

#### NFR04 Security of credentials and payment data

**User requirement.** My password and card details should be safe.

**System requirement.** Passwords shall be stored only as salted PBKDF2-SHA-256 hashes using the Web Crypto API. Card data shall never be persisted. The site shall send a Content Security Policy that blocks inline scripts and third-party script origins.

**Rationale.** Even a demonstration system must not normalise unsafe handling of secrets.

**Fit criteria.**

- Searching local storage after registration finds no plain-text password.
- Searching storage after a card payment finds no card number.
- The deployed page has a Content Security Policy without unsafe-inline for scripts.
- Temporary passwords (FR18) and sample account passwords (FR21) are stored only as salted PBKDF2-SHA-256 hashes, like every other password.
- Sample accounts exist only in a browser where the sample centre was loaded, and give access only to that browser's own sample data.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / security | must | OWASP ASVS 4.0 level 1 (D4) | FR01, FR09 | UC-01, UC-05 | v0.5.0 | changed |

<a id="nfr05"></a>

#### NFR05 Personal data protection

**User requirement.** My personal data should only be used for my orders and I should be able to delete it.

**System requirement.** The system shall collect only the personal data needed to deliver an order (name, email, address) and shall let a customer delete their account. Deletion shall remove the account, credentials, addresses and cart, and shall anonymise the customer's past orders so that each stall keeps only the items, amounts and times, shown as placed by "Deleted customer" with no name, email or address.

**Rationale.** Data minimisation and the right to withdraw consent under PDPA 2010.

**Fit criteria.**

- The registration form asks only for name, email and password.
- After deletion, storage holds no account, credential, address or cart for the customer.
- Past orders remain for the stall, marked "Deleted customer", with no name, email or address.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| external / legislative | must | Personal Data Protection Act 2010, Malaysia (D2) | FR01 | UC-01, UC-14 | v0.4.0 | baselined |

<a id="nfr06"></a>

#### NFR06 Reliability of the cart

**User requirement.** I should not lose my cart if the page reloads or my connection drops.

**System requirement.** The cart and in-progress orders shall survive page reloads and loss of network, and the client shall recover from corrupted stored data by starting a new cart rather than failing.

**Rationale.** A reload that lost the cart was the worst failure found in the paper prototype walkthrough (P1).

**Fit criteria.**

- Reloading restores the cart (shared with FR08).
- Writing invalid JSON into the stored cart and reloading shows an empty cart and no error screen.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / dependability | should | Assumed paper prototype walkthrough (P1) | FR08 | UC-04 | v0.5.0 | baselined |

<a id="nfr07"></a>

#### NFR07 Portability and responsive layout

**User requirement.** It should work on my phone and on my laptop.

**System requirement.** The client shall work on the two latest versions of Chrome, Edge, Firefox and Safari, on viewports from 360 px to 1920 px wide, without horizontal scrolling.

**Rationale.** Customers order from phones; stall demos run on laptops.

**Fit criteria.**

- End-to-end tests pass in Chromium, Firefox and WebKit.
- No view scrolls horizontally at 360 px.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / portability | must | Assumed workshop (W1) | - | all | v1.0.0 | baselined |

<a id="nfr08"></a>

#### NFR08 Maintainability

**User requirement.** The code should be easy to change safely.

**System requirement.** Every change shall reach main through a pull request that passes CI (format, lint, type check, unit tests, build). The Rust order engine shall keep line coverage at or above 85 percent and the client at or above 70 percent.

**Rationale.** Change is certain (Lehman); tests and review keep it safe.

**Fit criteria.**

- Branch protection requires the CI check on main.
- Coverage reports in CI meet the thresholds.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| organisational / development | must | Assumed workshop (W1); course brief (D1) | - | none (process) | v0.2.0 | baselined |

<a id="nfr09"></a>

#### NFR09 Free, static hosting

**User requirement.** Running the system should cost nothing.

**System requirement.** The system shall be deployable as static files to a free static host (Vercel) with no server and no paid service.

**Rationale.** Zero budget; also removes server operations from release 1.

**Fit criteria.**

- The deployed build runs on the free static host and the site works with no other service.
- Hosting the site uses only the host's free plan, with no paid add-on and no server-side function.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| organisational / operational | must | Project constraint (zero budget); assumed workshop (W1) | - | none (deployment) | v0.2.0 | changed |

<a id="nfr10"></a>

#### NFR10 Localisation for Malaysia

**User requirement.** Prices and times should look the way I expect in Malaysia.

**System requirement.** Prices shall be shown in Malaysian ringgit (for example RM 12.90) and times in the Asia/Kuala_Lumpur time zone; all money arithmetic shall use integer sen, never floating point.

**Rationale.** Floating-point money causes rounding errors in totals.

**Fit criteria.**

- All prices render as RM followed by two decimals.
- The order engine stores and adds money as integer sen.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / usability | should | Assumed persona sessions (C1, C2, C3) | - | UC-03, UC-04, UC-05 | v0.3.0 | baselined |

<a id="nfr11"></a>

#### NFR11 Timeliness of order events

**User requirement.** When something happens to an order, everyone looking at it should see it straight away.

**System requirement.** An order event (placed, accepted, rejected, status change, cancelled) shall be visible in every open customer and kitchen view of that order within 1 s on the same device, without a manual refresh. Events shall be delivered in the order they happened.

**Rationale.** Kitchen staff glance at the screen between dishes; a delay of several seconds reads as a missed order.

**Fit criteria.**

- In an end-to-end test with a customer tab and a kitchen tab, each event appears in the other tab within 1 s.
- Events replayed out of order are rejected or reordered so the view never shows an earlier status after a later one.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / efficiency | must | Assumed persona session (K1); conflict CF-04 | FR06, FR14, FR15 | UC-06, UC-10 | v0.6.0 | proposed |

<a id="nfr12"></a>

#### NFR12 Role-based access control

**User requirement.** Only the right people should see kitchen, stall and admin screens.

**System requirement.** Every account shall have exactly one role: customer, kitchen staff, stall owner or administrator. Kitchen staff and stall owners shall see only their own stall. The order engine, not only the view, shall refuse any action the role does not allow.

**Rationale.** Hiding a button is not access control; checks must sit where the rule is enforced.

**Fit criteria.**

- Opening a kitchen, stall or admin route as a customer shows a not-authorised view.
- Calling an engine action with a role that lacks the permission returns an authorisation error.
- An owner of stall A cannot read or change stall B's orders or menu.
- Only an administrator can create stall owner accounts (FR18), and only a stall owner can create kitchen staff accounts for their stall (FR20).

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / security | must | Assumed persona session (A1); OWASP ASVS 4.0 level 1 (D4) | FR01 | UC-10, UC-11, UC-12 | v0.6.0 | proposed |

<a id="nfr13"></a>

#### NFR13 Availability and offline start

**User requirement.** The app should still open when my mobile data is weak.

**System requirement.** After the first visit, the client shall start and show the cached stall list and menus with no network connection, and shall tell the customer clearly that ordering needs a connection. The hosted site shall rely only on the free static host (NFR09) for availability.

**Rationale.** Persona P-C1 orders on patchy hostel mobile data; a blank screen loses the customer.

**Fit criteria.**

- With the network disabled after one visit, a reload shows the stall list and an offline banner.
- Placing an order while offline is blocked with a message; the cart is kept (NFR06).

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / dependability | should | Assumed persona session (C1); NFR09 | NFR06, NFR09 | UC-02, UC-03 | v1.0.0 | proposed |

<a id="nfr14"></a>

#### NFR14 Complete translations

**User requirement.** Every word I see should be in the language I chose, never a mix.

**System requirement.** Every interface string shall exist in both English and Bahasa Melayu, kept in one message file per language, and no interface text shall be written directly in a component. Dates and times shall be formatted for the chosen language, while money stays in the RM format of NFR10 and times stay in the Asia/Kuala_Lumpur time zone.

**Rationale.** A half-translated screen reads as broken; a build check is the only reliable way to stop missing translations reaching users.

**Fit criteria.**

- The build fails if any message key is missing, or empty, in either language file.
- An automated scan of every view in each language finds no text from the other language, apart from stall-entered names and descriptions and the hand-written stall tags Tutup, Habis, Baru and Siap.
- Dates show in the chosen language's format, and prices still render as RM with two decimals in both languages.

| Category | Priority | Source | Depends on | Use cases | Release | Status |
|---|---|---|---|---|---|---|
| product / usability | should | Project owner's request (CR-08); WCAG 2.2 (D3) | NFR10 | all | v1.0.0 | proposed |

<!-- END GENERATED: requirements -->

## 7. System models

The full models live in `docs/design/`. Two are part of the requirements because several requirements refer to them.

### 7.1 Context

```mermaid
flowchart LR
  C([Customer]) -->|browse, order, track, rate| FOS[Food Ordering System]
  K([Kitchen staff]) -->|accept, reject, update status| FOS
  M([Stall owner]) -->|menu, hours, prep time| FOS
  A([Administrator]) -->|create, suspend stalls| FOS
  D([Delivery provider, simulated]) -->|picked up, on the way, delivered| FOS
  FOS -->|status, estimate| C
  FOS -->|new orders, alerts| K
```

### 7.2 Order state machine

Referenced by FR06, FR12, FR14 and FR15. Only the transitions shown are allowed; the order engine rejects every other one.

```mermaid
stateDiagram-v2
  [*] --> Placed: customer places order (FR05)
  Placed --> Accepted: kitchen accepts (FR14)
  Placed --> Rejected: kitchen rejects with reason (FR14)
  Placed --> Cancelled: customer cancels (FR12)
  Accepted --> Preparing: kitchen (FR15)
  Accepted --> Cancelled: customer cancels (FR12)
  Preparing --> Ready: kitchen (FR15)
  Ready --> PickedUp: delivery provider (FR06)
  PickedUp --> OnTheWay: delivery provider (FR06)
  OnTheWay --> Delivered: delivery provider (FR06)
  Delivered --> [*]
  Rejected --> [*]
  Cancelled --> [*]
```

## 8. Assumptions and constraints

| ID | Assumption or constraint | Affects | If it proves false |
|---|---|---|---|
| AS-01 | The persona sessions reflect real customers', kitchen staff's and stall owners' needs | All requirements with an assumed source | Hold real interviews ([script](elicitation.md#6-script-for-real-interviews)) and raise change requests |
| AS-02 | Customer, kitchen and stall owner views used for demonstration run on the same device or browser profile | NFR11, FR14 | Enable the optional live mode (section 5) |
| AS-03 | Release 1 serves one hawker centre with one delivery zone, so every listed stall delivers to every customer; delivery-area filtering is not needed | FR02, FR11 | Add a delivery-area requirement and filter FR02 by it |
| AS-04 | Card payment is simulated and no money moves | FR09, NFR04 | Real payments need a new requirement set and a server (WH-01) |
| AS-05 | Each browser holds its own hawker centre: accounts, menus and orders live only on that device. Whoever opens the app first in a fresh browser may create its administrator; this is acceptable because that administrator controls only that browser's local data. The sample logins are published on purpose and unlock only the sample data in the browser that loaded it | FR21, NFR04, NFR12 | Move accounts to the optional live mode with a server (section 5) before any real use |
| AS-06 | ~~Until first-run set-up arrives with v0.4.0 (FR21), the browse release (v0.3.0) loads the sample stalls and menus automatically on first visit, so the live site shows a working catalogue from v0.3.0~~ **Closed in v0.4.0:** the first-run set-up screen replaces the automatic load, and the sample centre now loads only from "Load sample centre" (FR21, CR-07) | FR02, FR03, FR07, FR21 | |
| CO-01 | Zero budget: only free services | NFR09 | |
| CO-02 | Money is in Malaysian ringgit, times in Asia/Kuala_Lumpur | NFR10 | |

## 9. System evolution and change log

Requirements change; Sommerville §4.7 describes managing that change through identification, analysis and costing, and implementation. Every change after a requirement is baselined goes through this table and a GitHub issue labelled `type : change-request`, and the requirement's status becomes `changed`.

| ID | Requirement | Change | Reason | Impact (from the traceability matrix) | Status |
|---|---|---|---|---|---|
| CR-01 | FR05 | Order records chosen options, delivery fee and service fee; service fee is a flat RM 0.50 by default, set by the administrator; estimate uses preparation time | Paper prototype walkthrough (P1) showed customers want the fee breakdown; FR13 and FR17 added | UC-05; OrderService, price_cart; UT-CORE-04 | Accepted |
| CR-02 | FR06 | Statuses extended to Placed, Accepted, Preparing, Ready, Picked up, On the way, Delivered, with Rejected and Cancelled as end states; kitchen drives the first three; updates come through the DeliveryProvider interface | Kitchen side added (FR14, FR15); cancellation rule (FR12) | UC-06, UC-07, UC-10; OrderStateMachine; UT-CORE-05, UT-CORE-06 | Accepted |

| CR-03 | All | Product scope set as a hawker centre: every "restaurant" becomes a "stall" of one centre, the restaurant manager becomes the stall owner, the platform administrator becomes the hawker centre administrator; FR20 added for staff accounts | Project owner's decision on the product scope (20 Dec 2026) | Every use case and design element name with "restaurant" | Accepted |
| CR-04 | FR14 | The kitchen queue has four groups, New, Accepted, Preparing and Ready, instead of three; a fit criterion is added at the end for the separate accept and start actions | The system models and kitchen design keep accepting and starting an order as separate actions, matching the Accepted status of the order state machine (SRS 7.2) | UC-10; KitchenQueueView; UT-CORE-11, CT-KITCHEN-01 | Accepted |
| CR-05 | FR18, FR20, NFR04, new FR21 | With no server, accounts first exist through a set-up screen: the first visitor in a browser with no administrator either creates the administrator or loads a sample centre with one account per role; the administrator assigns stall owners with temporary passwords; owners create kitchen staff with temporary passwords (FR20); every temporary password must be changed at first sign-in, while sample accounts are exempt. Fit criteria appended at the end of FR18, FR20 and NFR04 | Static hosting has no server to create accounts, and the project owner wants a live link anyone can try (CF-06) | UC-12, UC-15; SetupView, SampleCentreSeed, AuthService; CT-SETUP-01, CT-SETUP-02, UT-AUTH-05 | Accepted |
| CR-06 | NFR09, NFR13 | Hosting moves from GitHub Pages to a free static host (Vercel); the app stays fully static. NFR09 fit 1 reworded for the new host without changing its meaning; fit 2 appended (free plan only, no server-side function) | Project owner's choice of host (20 Dec 2026), recorded in ADR-0013 | Deploy workflow; ST-08 | Accepted |
| CR-07 | AS-06 (assumption) | Closes AS-06. From v0.4.0 the first-run set-up screen (FR21) replaces the automatic loading of sample stalls and menus used in v0.3.0; the sample centre loads only when "Load sample centre" is chosen. No requirement text or fit criterion changes | First-run set-up delivered in v0.4.0 | UC-02, UC-15; SetupView, SampleCentreSeed | Accepted |
| CR-08 | New FR22, NFR14 | The interface is offered in English and Bahasa Melayu, with a language switch on every screen, the choice remembered on the device and the first-visit language taken from the browser; every interface string must exist in both languages, checked at build time. Stall-entered names are not translated, and the hand-written stall tags Tutup, Habis, Baru and Siap stay in Malay in both languages as a named exception (project owner's decision) | Project owner's request (23 Dec 2026) | Every use case; I18nProvider, LanguageSwitch, message files; UT-WEB-02, UT-WEB-03, CT-I18N-01, AT-15, AT-16 | Accepted |

**Expected evolution.** Likely future requirements, kept in mind so the design does not block them: carts and orders that combine several stalls of the centre (CF-05), several hawker centres, real payment gateway (WH-01), real courier feed and map (WH-02), several delivery zones (AS-03), push notifications (WH-06), a native mobile app sharing the order engine.

## 10. Appendices

- [Stakeholders and personas](stakeholders.md)
- [Elicitation and analysis](elicitation.md)
- [Use cases](use-cases.md)
- [Requirements validation](validation.md)
- [Traceability matrix](traceability.md)
- [Requirements catalogue](requirements.yml)
