# ADR-0010: Simulated delivery through a deterministic plan

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** FR06, NFR11

## Context

FR06 requires Picked up, On the way and Delivered to come through a `DeliveryProvider` interface, simulated in release 1, and requires that swapping the provider needs no change to views. With one engine per tab (ADR-0006), no single tab can own a timer, and all tabs may be closed while an order is on its way.

## Decision

- When an order becomes Ready, `transition` writes a `delivery_plan` with times for each delivery step inside the centre's `travel_minutes`, and sets the estimate to the planned delivery time.
- Every open tab runs a 1-second tick that asks `due_delivery_steps(order, now)` which steps are due and applies each through `transition` with a version check. A losing tab's `version_conflict` is ignored.
- Overdue steps are applied in order when any tab next opens.
- For demonstrations, `setSimulationSpeed(f)` passes `speed` to the Ready transition, which divides the plan and the estimate together.

## Consequences

- No tab is special, and closing tabs does not stall deliveries.
- The customer's estimate always matches the plan, including in demo speed.
- A real provider would implement the same port and push steps instead of planning them.

## Alternatives considered

- A timer in the tab that marked the order ready: rejected; the order stalls if that tab closes.
- Random delays: rejected; untestable and the estimate could not be truthful.
