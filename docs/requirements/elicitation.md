# Requirements elicitation and analysis

Part of the [Food Ordering System requirements](README.md). This file records how the requirements were found, sorted, prioritised and agreed, following the elicitation and analysis process in Sommerville, *Software Engineering*, 10th ed., §4.3 (Figure 4.7).

## 1. Process

Elicitation ran as the four-activity spiral Sommerville describes, repeated three times (one round per row of the table in section 3):

1. **Discovery and understanding.** Talk through each stakeholder's work using personas and scenarios; read the source documents (course brief, PDPA 2010, WCAG 2.2, OWASP ASVS).
2. **Classification and organisation.** Group what was found into functional areas (browse, order, account, tracking, kitchen, administration) and into Sommerville's non-functional classes (product, organisational, external).
3. **Prioritisation and negotiation.** Rank every requirement with MoSCoW and settle conflicts between stakeholders (section 4).
4. **Documentation.** Write each requirement into [`requirements.yml`](requirements.yml), the single source of truth, and from there into the [SRS](srs.md) and the GitHub issues.

The starting point was the six original requirement issues (#1 to #6). Each later requirement names the session or document it came from in its `source` field.

## 2. Techniques

| Technique | Why it fits this project | Used in |
|---|---|---|
| Persona interviews | No access to a live customer base; personas stand for the main user groups and keep discussion grounded in a person's goals | C1, C2, C3, R1 |
| Scenarios (stories) | Sommerville §4.3.2: people find it easier to talk about a concrete situation than an abstract system | K1, A1, all customer sessions |
| Paper prototype walkthrough | Cheapest way to find missing steps before any code exists | P1 |
| Requirements workshop | Lets the development team agree constraints, priorities and the release plan in one sitting | W1 |
| Document analysis | Legal, accessibility and security requirements come from external documents, not users | D1-D4 |

**All sessions C1, C2, C3, K1, R1, A1, P1 and W1 are assumed, persona-based elicitation.** Each is a role-played walkthrough: a team member takes the persona from [stakeholders.md](stakeholders.md#2-personas), works through the scenario aloud, and the needs, frustrations and questions that come up are written down. They stand in for interviews with real users and are not a record of them; every requirement sourced from them is an assumption to be confirmed. Only the document analyses D1 to D4 rest on real sources. Section 6 gives the script to use when real interviews are held, so their findings can confirm or change these requirements.

## 3. Elicitation sessions

| ID | Session (assumed unless D) | Persona or source | Scenario | Main findings | Requirements |
|---|---|---|---|---|---|
| C1 | Customer persona interview | P-C1 Aisyah | Order dinner to the hostel on mobile data with RM 15 | Chooses by rating then fee; wants halal tag; reorders the same meals; most worried about not knowing the arrival time | FR01, FR02, FR03, FR05, FR06, FR10, FR11, FR19, NFR01, NFR13 |
| C2 | Customer persona interview | P-C2 Daniel | Build a shared cart for three flatmates with dish changes | Needs size and add-on choices with prices; edits the cart many times; searches by vegetarian | FR04, FR07, FR08, FR10, FR13 |
| C3 | Customer persona interview | P-C3 Mei Ling | Order lunch to the office using keyboard and screen reader | Saved addresses; full keyboard path; motion that can be turned down; clear estimate | FR03, FR06, FR07, FR11, NFR03 |
| K1 | Kitchen scenario walkthrough | P-K1 Hafiz | Lunch rush, 15 orders in 20 minutes | New orders must be impossible to miss; status change in one tap; customer should see it at once | FR14, FR15, NFR11 |
| R1 | Stall owner persona interview | P-R1 Puan Rohana | An ingredient runs out at 7 pm; a customer cancels after cooking starts; a new helper starts the evening shift | Mark items sold out instantly; set hours and preparation time; allow cancellation only before preparation; give staff their own sign-in | FR12, FR16, FR17, FR20 |
| A1 | Administrator scenario walkthrough | P-A1 Arjun | Onboard a new stall and suspend one that keeps missing orders | Add and suspend stalls; nobody else may reach these screens | FR18, NFR12 |
| P1 | Paper prototype walkthrough | P-C1, P-C2 | Cart and checkout screens sketched on paper | No way to change a quantity or add a note; a reload lost the cart in the flow as drawn; customers want to see the fee breakdown | FR08, NFR06, FR05 (change CR-01) |
| W1 | Requirements workshop | Development team | Agree constraints, priorities and the release plan | Zero budget, static hosting, Rust order engine compiled to WebAssembly, MoSCoW ranking, search as a should | FR07, NFR02, NFR07, NFR08, NFR09 |
| D1 | Document analysis | Course brief and assessment criteria | | Traceable requirements, tests and versioned releases are assessed | NFR08 |
| D2 | Document analysis | Personal Data Protection Act 2010 (Malaysia) | | Collect only what is needed; allow withdrawal of consent and deletion | NFR05 |
| D3 | Document analysis | WCAG 2.2 | | Level AA as the accessibility target | NFR03 |
| O1 | Project owner's request | Project owner, 23 Dec 2026 | Use the app in Bahasa Melayu as well as English | Language switch; every string in both languages | FR22, NFR14 |
| D4 | Document analysis | OWASP ASVS 4.0, level 1 | | Credential storage, no card data at rest, role checks, content security policy | NFR04, NFR12 |

## 4. Conflicts and how they were resolved

Sommerville notes that stakeholders' requirements often conflict and that negotiation is part of analysis. These are the conflicts found and the agreed outcome.

| ID | Conflict | Between | Resolution | Affects |
|---|---|---|---|---|
| CF-01 | Customers want to cancel any time; the stall loses food cooked for a cancelled order | SH-01, SH-04 | Cancellation allowed only while the order is Placed or Accepted | FR12 |
| CF-02 | Rich motion is part of the design direction; motion disorients some users | SH-07, SH-01 (P-C3) | All motion respects `prefers-reduced-motion`; only transform and opacity are animated | NFR02, NFR03 |
| CF-03 | Customers expect real card payment; real payment processing needs a merchant account and a server, which breaks the zero budget | SH-01, SH-07 | Release 1 offers cash on delivery and a simulated card step that validates format only (validation check V-07) | FR09, NFR04, NFR09 |
| CF-04 | Kitchen staff want orders pushed instantly; static hosting has no server to push from | SH-03, SH-07 | Release 1 delivers events through a simulated provider shared between browser tabs on the same device; the `DeliveryProvider` interface keeps a real server possible later | FR06, FR14, NFR09, NFR11 |
| CF-05 | Customers want one order that mixes stalls of the hawker centre; each stall prepares and hands over its food separately, and one stall per order keeps one kitchen queue entry and one status timeline per order | SH-01, SH-04, SH-06 | One stall per cart in release 1, with a confirmation before the cart is replaced; multi-stall orders recorded as expected evolution (SRS section 9) | FR04 |
| CF-06 | The project owner wants a live link anyone can open and try; static hosting has no server to create or check accounts, and published logins normally weaken security | SH-07, SH-08, SH-05 | First-run set-up per browser plus an optional sample centre whose logins are shown on sign-in and unlock only local sample data (FR21, SRS assumption AS-05) | FR21, NFR04 |

## 5. Out of scope for release 1 ("won't have")

These came up in elicitation and were agreed as **won't have this time** in MoSCoW terms. They are recorded so they are not lost.

| ID | Request | Raised in | Reason |
|---|---|---|---|
| WH-01 | Real card or e-wallet payment | C1, C2 | Needs a payment gateway account and a server (CF-03) |
| WH-02 | Live rider position on a map | C1 | Needs a real courier feed and a paid map service |
| WH-03 | Carts with items from several stalls in one order | C2 | CF-05 |
| WH-04 | Promotion and voucher codes | C1 | No business owner to define promotions yet |
| WH-05 | Chat between customer and rider | C3 | Needs a real-time server |
| WH-06 | Push notifications when the browser is closed | C1, K1 | Needs a push service and server keys |
| WH-07 | Showing only stalls that deliver to the customer's area | C1 | Release 1 serves one delivery zone (SRS assumption AS-03) |

## 6. Script for real interviews

When real users are available, hold a 20-minute interview per participant with this script and log it as a new session (C4, K2 and so on). Change a requirement only through a change request in the [change log](srs.md#9-system-evolution-and-change-log).

1. Tell me about the last time you ordered food. What did you order, from where, and how?
2. How did you choose the stall? What did you look at first?
3. Was there anything you wanted to change about the order after choosing it? What happened?
4. What happened between paying and the food arriving? What did you want to know during that time?
5. Has an order ever gone wrong? What would have helped?
6. (Kitchen and stall staff) Walk me through a busy hour. When do you look at new orders, and what makes you miss one?
7. Is there anything you would refuse to use an app for?

For each answer, note the need behind it, link it to an existing requirement ID if one covers it, or propose a new one.
