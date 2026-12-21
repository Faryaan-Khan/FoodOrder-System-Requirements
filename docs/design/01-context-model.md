# 1. Context model

> Sommerville, *Software Engineering* (10th ed.), §5.1: a context model shows what lies inside the system boundary and which people and systems it exchanges data with.

## 1.1 System boundary

The **Food Ordering System (FOS)** lets students and staff around Albukhary International University order from the stalls of one hawker centre for delivery to a single delivery zone, lets each stall's kitchen run its queue live, lets a stall owner keep the menu and hours up to date, and lets a hawker centre administrator add and suspend stalls.

The whole system runs in the browser and is served as static files from Vercel (NFR09, ADR-0013). Everything inside the box is built in this repository. Everything outside it is an actor or an external system the design interfaces with but does not control.

```mermaid
flowchart LR
    customer(["Customer"])
    kitchen(["Kitchen staff"])
    owner(["Stall owner"])
    admin(["Hawker centre administrator"])

    subgraph fos["Food Ordering System (in the browser)"]
        direction TB
        views["React views"]
        engine["Order engine<br/>(Rust/WASM core + TypeScript host)"]
        store[("IndexedDB")]
        bus{{"OrderEventBus"}}
        views <--> engine
        engine <--> store
        engine <--> bus
    end

    pages[["Vercel<br/>(static hosting)"]]
    delivery[["DeliveryProvider<br/>(simulated in release 1)"]]
    platform[["Browser platform<br/>(Service Worker cache, Web Crypto)"]]

    customer -- "browse, search, customise,<br/>order, track, rate" --> views
    kitchen -- "accept or reject,<br/>prepare, mark ready" --> views
    owner -- "menu, availability, hours,<br/>prep time, staff accounts" --> views
    admin -- "create, suspend, reinstate stalls;<br/>service fee, travel time" --> views

    pages -- "HTML, JS, WASM, seed data" --> fos
    engine -- "ready order, plan" --> delivery
    delivery -- "picked up, on the way,<br/>delivered" --> engine
    engine -- "hash passwords,<br/>cache app for offline" --> platform
```

## 1.2 Actors and external systems

| Actor or system | Kind | Goals | Interface | Requirements |
| --- | --- | --- | --- | --- |
| Customer | Person | Find a stall quickly, customise dishes, pay, know when food arrives | Phone browser | FR01-FR13, FR19 |
| Kitchen staff | Person | See new orders at once, accept or reject, mark progress | Kitchen view on a tablet or laptop | FR14, FR15 |
| Stall owner | Person | Keep menu, prices, availability, hours and prep time right; manage kitchen staff accounts | Owner view | FR16, FR17, FR20 |
| Hawker centre administrator | Person | Add stalls and their owners; suspend or reinstate them; set the service fee and travel time | Admin view | FR05, FR18 |
| DeliveryProvider | External system | Move a ready order through picked up, on the way and delivered | `DeliveryProvider` port; a simulated provider in release 1 | FR06 |
| Vercel | External system | Serve the built site at no cost, with a preview per pull request | Static files over HTTPS, no server functions | NFR09, NFR13 |
| Browser platform | External system | Storage, cryptography, cross-tab messaging, offline cache | IndexedDB, Web Crypto, BroadcastChannel, Service Worker | NFR04, NFR06, NFR11, NFR13 |

## 1.3 Out of scope

- Real payment processing. Card payment is simulated and no card data leaves the form (FR09).
- Real couriers, route planning and more than one delivery zone. Delivery steps come from the simulated provider, with one travel time for the zone (FR05, FR06).
- A shared server or database. Data lives on the device, so a customer and a kitchen see each other's events when they use the same browser profile, for example two tabs side by side (NFR11). [06-architecture.md](06-architecture.md) section 6.6 shows how a server could be added later without changing the views.
- Stall payouts, commission, promotions and loyalty schemes.

These limits are recorded so later change requests can be checked against them (Sommerville §4.6).

## 1.4 Process context: one order, end to end

The context diagram shows structure. This activity diagram, in the style of Sommerville Fig. 5.2, shows how the system fits the real process of a delivery order.

```mermaid
flowchart TD
    A([Customer opens the app]) --> B[Pick a stall from the rated list or search]
    B --> C[Customise dishes and fill the cart]
    C --> D{Signed in with an address?}
    D -- no --> D1[Sign in or register, add an address] --> E
    D -- yes --> E[Choose cash on delivery or simulated card]
    E --> F[Place order: Placed]
    F --> G{Kitchen decision}
    G -- reject with reason --> R[Rejected] --> Z([End])
    G -- accept --> H[Accepted]
    H --> X{Customer cancels before preparation?}
    X -- yes --> C1[Cancelled] --> Z
    X -- no --> I[Preparing]
    I --> J[Ready]
    J --> K[Picked up]
    K --> L[On the way]
    L --> M[Delivered]
    M --> N[Customer may rate within 7 days] --> Z
```
