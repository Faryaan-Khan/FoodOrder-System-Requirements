# 5. Behavioural model: order state machine

> Sommerville §5.4.2: a state diagram shows how a system responds to events. An order is the object whose behaviour matters most here; this diagram is the single definition used by the Rust core, the views and the tests.

## 5.1 State diagram

```mermaid
stateDiagram-v2
    direction LR
    [*] --> placed : placeOrder [customer]

    placed --> accepted : accept [kitchen | manager]
    placed --> rejected : reject(reason) [kitchen | manager]
    placed --> cancelled : cancel [owning customer]

    accepted --> preparing : startPreparing [kitchen | manager]
    accepted --> cancelled : cancel [owning customer]

    preparing --> ready : markReady [kitchen | manager] / write delivery plan

    ready --> picked_up : plan.picked_up_at reached [delivery provider]
    picked_up --> on_the_way : plan.on_the_way_at reached [delivery provider]
    on_the_way --> delivered : plan.delivered_at reached [delivery provider]

    delivered --> [*]
    rejected --> [*]
    cancelled --> [*]

    note right of delivered
        rate(1..5) allowed once,
        within 7 days (FR19).
        Status does not change.
    end note
```

## 5.2 Transition table

Every row is a test case for the core (`fos-core/src/state_machine.rs`). Anything not listed is rejected with `invalid_transition`, including skipping a status and moving backwards (FR06, FR15).

| # | From | Event | Guard | To | Actor | Effects |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | (none) | placeOrder | cart valid, restaurant open and not suspended, total matches | placed | customer | Snapshot lines and address; ETA = prep + 3 + delivery |
| T2 | placed | accept | actor's restaurant is the order's | accepted | kitchen, manager | ETA recalculated |
| T3 | placed | reject | reason in fixed list | rejected | kitchen, manager | Reason shown to customer; ETA frozen |
| T4 | placed | cancel | actor owns the order | cancelled | customer | Tracking stops; ETA frozen |
| T5 | accepted | cancel | actor owns the order | cancelled | customer | As T4 |
| T6 | accepted | startPreparing | actor's restaurant | preparing | kitchen, manager | ETA recalculated |
| T7 | preparing | markReady | actor's restaurant | ready | kitchen, manager | Delivery plan written; ETA = 3 + delivery |
| T8 | ready | pickUp | now ≥ plan.picked_up_at | picked_up | delivery provider | ETA = delivery |
| T9 | picked_up | depart | now ≥ plan.on_the_way_at | on_the_way | delivery provider | ETA = delivery from departure |
| T10 | on_the_way | deliver | now ≥ plan.delivered_at | delivered | delivery provider | ETA frozen; payment `due_on_delivery` becomes settled in the record |

Every accepted transition also:

1. checks `expected_version` equals the stored version, otherwise `version_conflict`;
2. appends a `StatusEvent` with actor and time;
3. increments `version` by 1;
4. is published as `order.status_changed` after the write commits.

## 5.3 What each role sees as possible

`allowed_actions(order, role, now)` in the core drives which buttons the views show, so the view and the engine cannot disagree.

| Status | Customer (owner) | Kitchen / manager (own restaurant) |
| --- | --- | --- |
| placed | cancel | accept, reject |
| accepted | cancel | start_preparing |
| preparing | none | mark_ready |
| ready, picked_up, on_the_way | none | none |
| delivered | rate (once, within 7 days) | none |
| rejected, cancelled | none | none |

## 5.4 Kitchen queue view state

The kitchen view groups orders by status. FR14 names three groups (New, Preparing, Ready); the view also shows Accepted, because accepting and starting are separate one-tap steps in FR14 and FR15.

```mermaid
stateDiagram-v2
    direction LR
    state "New (placed)" as New
    state "Accepted" as Acc
    state "Preparing" as Prep
    state "Ready" as Ready
    state "Leaves queue" as Out
    [*] --> New : order.placed event, alert + optional sound
    New --> Acc : Accept
    New --> Out : Reject(reason) or customer cancels
    Acc --> Prep : Start
    Acc --> Out : customer cancels
    Prep --> Ready : Ready
    Ready --> Out : picked up by delivery provider
```
