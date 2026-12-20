# Stakeholders and personas

Part of the [Food Ordering System requirements](README.md). The system serves one hawker centre: many independent stalls in one app, with delivery. Requirements engineering starts by finding everyone who is affected by the system or has a say in it (Sommerville, *Software Engineering*, 10th ed., §4.3). This file lists them, says what each one wants, and gives the personas used to elicit and check the requirements.

## 1. Stakeholder register

| ID | Stakeholder | Type | Interest in the system | Influence | Main requirements |
|---|---|---|---|---|---|
| SH-01 | Customer (student or staff) | End user | Find food quickly, order without mistakes, know when it arrives | High | FR01-FR13, FR19, NFR01-NFR03, NFR10 |
| SH-02 | Visitor (not signed in) | End user | Browse stalls and menus before committing to an account | Medium | FR02, FR03, FR07 |
| SH-03 | Kitchen staff | End user | See new orders at once, update their status with one action | High | FR14, FR15, NFR11 |
| SH-04 | Stall owner | End user, business owner | Keep the menu, prices and opening hours correct; control what can be cancelled; manage staff sign-ins | High | FR12, FR16, FR17, FR20 |
| SH-05 | Hawker centre administrator | Operator | Add, suspend and review stalls; keep the catalogue trustworthy | Medium | FR18, NFR12 |
| SH-06 | Delivery provider (simulated in release 1) | External system | Report pick-up and delivery events through a stable interface | Low | FR06 |
| SH-07 | Development team | Developer | A codebase that is safe to change and cheap to run | High | NFR08, NFR09 |
| SH-08 | Course lecturer and assessors | Regulator (academic) | Evidence of a disciplined SE and RE process: traceable requirements, tests and releases | High | All; [traceability matrix](traceability.md) |
| SH-09 | Malaysian Personal Data Protection Department | Regulator (legal) | Personal data handled under the Personal Data Protection Act 2010 | Medium | NFR05 |

Influence is the stakeholder's power to change the requirements. Interest and influence together set how each group was consulted (section 3).

## 2. Personas

Personas are imagined but realistic users that stand for a stakeholder group. They keep the team arguing about a person's needs rather than about features. Every persona below was walked through the scenarios in [elicitation.md](elicitation.md).

### P-C1 Aisyah, 21, second-year student (customer)

- Lives in campus hostel, orders dinner three or four times a week on her phone over mobile data.
- Budget around RM 15 a meal; always checks the delivery fee before choosing.
- Halal food only; often orders the same two meals.
- Frustration: "I never know if the rider is five minutes away or thirty."
- Needs: rating-ordered list (FR02), halal tag (FR03), reorder (FR10), live tracking (FR06), fast load on mobile data (NFR01).

### P-C2 Daniel, 24, international postgraduate (customer)

- Shares orders with flatmates, so builds large carts and edits them a lot.
- Vegetarian; customises dishes (no onion, less spicy, extra rice).
- Uses a laptop in the library and a phone at home.
- Frustration: "I added the wrong size and had to start again."
- Needs: item customisation (FR13), cart editing and notes (FR08), search by diet (FR07), consistent layout on both devices (NFR07).

### P-C3 Mei Ling, 33, faculty staff member (customer)

- Orders lunch to the faculty office, dinner to home; two saved addresses.
- Uses a screen reader for long reading sessions because of eye strain, and keyboard shortcuts a lot.
- Frustration: "Animations that slide everything around make me lose my place."
- Needs: saved addresses (FR11), keyboard and screen-reader support (NFR03), reduced motion (NFR03), clear arrival estimates (FR06).

### P-K1 Hafiz, 28, kitchen lead at a char kway teow stall in the hawker centre (kitchen staff)

- Works with wet hands at a busy counter; glances at a tablet between dishes.
- Frustration: "If I miss a new order for two minutes, the customer cancels."
- Needs: a queue that shows new orders immediately with a clear alert (FR14, NFR11), one-tap status changes (FR15), large touch targets (NFR03).

### P-R1 Puan Rohana, 45, owner of a nasi campur stall (stall owner)

- Has run her stall in the hawker centre for 12 years; sets prices herself, changes the menu when ingredients run out.
- Will accept cancellations only before cooking starts.
- Needs: menu and availability editing (FR16), opening hours and preparation time (FR17), cancellation rule (FR12), separate sign-ins for her helpers (FR20).

### P-A1 Arjun, 30, hawker centre administrator

- Adds new stalls after checking their details; suspends any that keep missing orders.
- Needs: stall management (FR18), role-based access so customers cannot reach admin screens (NFR12).

## 3. How each group was consulted

| Group | Technique (Sommerville §4.3) | Record |
|---|---|---|
| Customers (SH-01, SH-02) | Persona interviews and scenarios | Sessions C1-C3 in [elicitation.md](elicitation.md#3-elicitation-sessions) |
| Kitchen staff (SH-03) | Scenario walkthrough of a lunch rush | Session K1 |
| Stall owner (SH-04) | Persona interview | Session R1 |
| Administrator (SH-05) | Scenario walkthrough | Session A1 |
| Development team (SH-07) | Requirements workshop | Session W1 |
| Lecturer (SH-08) | Course brief and assessment criteria | Document D1 |
| Regulator (SH-09) | Document analysis of the PDPA 2010 | Document D2 |
