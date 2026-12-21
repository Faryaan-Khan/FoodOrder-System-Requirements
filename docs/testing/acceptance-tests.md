# Acceptance Test Plan

Part of the [Master Test Plan](test-plan.md). Acceptance testing is the stage where the product owner decides whether a release is good enough to publish (Sommerville §8.4.1). The `UAT-*` cases here are listed with their requirement links in the [test case specification](test-cases.md).

## 1. The six-stage acceptance process

```mermaid
flowchart LR
  S1[1. Define<br/>acceptance criteria] --> S2[2. Plan<br/>acceptance testing]
  S2 --> S3[3. Derive<br/>acceptance tests]
  S3 --> S4[4. Run<br/>acceptance tests]
  S4 --> S5[5. Negotiate<br/>test results]
  S5 --> S6[6. Accept or reject<br/>the system]
  S5 -->|rework| S3
```

| Stage | What happens in this project | Output |
|---|---|---|
| 1. Define acceptance criteria | Written as fit criteria for each requirement in the catalogue. Each one is measurable. | `fit` entries in `requirements.yml` |
| 2. Plan acceptance testing | Decide who tests, on which devices, which scenarios and when, for this release. | Section 4 of the release test report |
| 3. Derive acceptance tests | Turn the fit criteria into the scenarios below, written from the personas. | `UAT-*` cases |
| 4. Run acceptance tests | Run on the preview deployment, on the testers' own phones and laptops, with the sample centre loaded (FR21). | Results in the release test report |
| 5. Negotiate test results | Each failure is reviewed: a defect, a requirement change request, or acceptable for this release. The outcome is recorded. | Bug issues or change requests |
| 6. Accept or reject | The product owner records the decision and the reason. | "Accepted" or "Rejected" in the release test report |

## 2. Testers and roles

| Role | Played by | Goal |
|---|---|---|
| Customer | Classmates on their own phones | Order quickly from a stall and know when the food will arrive |
| Stall kitchen staff | A tester on a laptop or tablet with the kitchen queue open | See new orders at once and move them through preparation without mistakes |
| Stall owner | A tester with the owner account of one stall | Keep the menu, prices, hours and staff accounts right |
| Hawker centre administrator | The product owner | Add, suspend and reinstate stalls |

Because the system keeps its data in the browser (NFR09), roles that must see each other's actions, such as a customer and the kitchen, are tested in two tabs or windows of the same browser on one device.

## 3. Scenarios

Each scenario runs from a fresh browser profile with the sample centre loaded from the set-up screen (FR21), unless it says otherwise. The sample logins shown on the sign-in screen give the stall owner, kitchen staff and customer roles. The **pass rule** is what the product owner checks to call the scenario passed.

### UAT-01 First order on a phone

> A student between classes opens the app on a phone, picks nasi lemak from the top-rated stall with an extra fried egg and extra sambal, pays cash on delivery and waits for the food.

1. Open the app on a phone in portrait.
2. Pick the first stall in the list and open its menu.
3. Open a dish, choose the required size and two add-ons, add it to the cart.
4. Register, add a delivery address and set it as default.
5. Check out with cash on delivery.

**Pass rule:** the tester orders without help in under three minutes; prices read like RM 12.90 throughout; the confirmation shows an order number and an estimated delivery time.

### UAT-02 Follow the order to the door

> The same student keeps the tracking screen open while the stall prepares the order.

1. Keep the customer tab from UAT-01 open; in a second window, sign in as the stall's kitchen staff.
2. Accept the order, start preparing, mark it ready.
3. Let the simulated delivery finish (raise the simulation speed for the session).

**Pass rule:** every status shows in the customer tab within about a second of the kitchen's action, with its time; the estimate changes at each step; the tester can always say what is happening and when the food will arrive.

### UAT-03 Order with reduced motion, keyboard and screen reader

> A customer who uses a keyboard and a screen reader, with reduced motion turned on in the operating system, orders a drink.

1. Turn on reduced motion in the operating system and start a screen reader (NVDA, VoiceOver or TalkBack).
2. Complete the UAT-01 journey without a mouse or touch.
3. Follow the order status as in UAT-02.

**Pass rule:** no movement animation plays, only short fades; every step is reachable and announced; focus is always visible; status changes are announced once each.

### UAT-04 Lunch rush in the kitchen

> Twelve orders reach one stall in five minutes while a second stall is also busy.

1. Open the kitchen queue for stall A and for stall B in two windows.
2. From customer tabs, place twelve orders at stall A and three at stall B in quick succession.
3. Work through stall A's queue: accept, reject one with a reason, prepare and mark ready.
4. As a customer, try to open stall A's kitchen screen.

**Pass rule:** every order appears in the right stall's queue, oldest first, and in no other; none is missed or handled twice; the rejected order shows its reason to the customer; the customer is refused the kitchen screen.

### UAT-05 Sold out and price change mid-service

> At 1 pm a stall runs out of sambal sotong and raises the price of teh tarik.

1. Place an order containing teh tarik.
2. As the stall owner, mark sambal sotong sold out and raise the teh tarik price, with a customer tab open on the menu.
3. As the stall owner, pause new orders for ten minutes.

**Pass rule:** the customer tab shows sambal sotong sold out without a reload; the order placed earlier keeps its original total; while paused, the stall shows as closed and new orders are refused, and orders already placed carry on.

### UAT-06 Fix a mistake and cancel in time

> A customer adds the wrong quantity, fixes it, places the order, then changes their mind.

1. Add a dish with quantity 3, change it to 1, add a note, remove another line.
2. Place the order.
3. Cancel it before the kitchen starts preparing; then try to cancel a second order after it reaches Preparing.

**Pass rule:** the totals follow every edit; the first cancellation works and tracking stops; the cancel action is not offered once preparation has started.

### UAT-07 Repeat order and rating

> A regular orders the same lunch as yesterday and rates it.

1. Open order history, reorder a past order that contains one item now sold out.
2. Place it, let it be delivered, rate it four stars.

**Pass rule:** the reorder takes under 30 seconds and names the skipped item; the stall's rating and rating count change after the rating; a second rating of the same order is refused.

### UAT-08 Poor connection

> The campus Wi-Fi drops while a customer is building an order.

1. Visit the app once online and add items to the cart.
2. Turn the network off and reload.
3. Try to place the order; turn the network back on and place it.

**Pass rule:** the stall list and menus load offline with a clear banner; the cart is still there; ordering explains that it needs a connection and works once the connection is back.

### UAT-09 Set up a centre, onboard and suspend a stall

> A hawker centre manager starts the app for the first time, adds a stall and later suspends another.

1. In a fresh browser profile, choose **Set up your centre** and create the administrator account.
2. Create a stall and assign its owner account with a temporary password.
3. Sign in as the new owner with the temporary password, set a new password, add one available item and create a kitchen staff account.
4. As the administrator, create a second stall, then suspend it.

**Pass rule:** the set-up screen appears only on the first run; the owner can do nothing until a new password is set; the new stall appears to customers only once it has an available item; the staff account sees only its own stall's queue; the suspended stall disappears from customers at once while its owner can still sign in and read past orders.

### UAT-10 Manage my account and delete my data

> A student graduates and wants their data gone.

1. Register, add two addresses, remove the default one.
2. Place an order.
3. Delete the account.

**Pass rule:** registration asks only for name, email and password; after removing the default address, the most recently added remaining address becomes the default; after deletion the account cannot sign in and the past order shows as "Deleted customer" with no address.

## 4. Acceptance record

The decision for each release goes in its release test report:

```text
Release:        vX.Y.Z
Commit:         <sha>
Tested on:      <devices and browsers>
Scenarios run:  UAT-.. to UAT-..
Result:         Accepted | Rejected
Reason:         <one or two sentences>
Signed:         Faryaan Khan, <date>
```
