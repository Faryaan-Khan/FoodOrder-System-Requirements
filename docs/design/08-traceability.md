# 8. Design traceability

> Sommerville §4.4: traceability links each requirement to the parts of the design that realise it, so the impact of a change can be found and every requirement can be shown to be addressed.

The requirements catalogue (`docs/requirements/requirements.yml`, v1.7.0) lists, for each requirement, the design elements that realise it. This page shows where each of those elements is defined in the design, and adds the design-only elements that the catalogue does not name.

## 8.1 Requirement to design

| Req | Design elements (catalogue names in **bold**) | Defined in |
| --- | --- | --- |
| FR01 | **AuthService**, **AccountStore**, **SignInView**, **RegisterView**; `register`, `signIn`; `validate_registration`; `WebCryptoPbkdf2` | 06 §6.4.2, 04 §4.3, api §3, ADR-0002 |
| FR02 | **CatalogService**, **rank_stalls**, **StallListView**; `stall_summary`, `open_state` | 06 §6.4.2, api §3 and §6 |
| FR03 | **CatalogService**, **MenuView**, **MenuItemCard**; `getMenu` | 06 §6.4.2, 04 §4.3 |
| FR04 | **Cart**, **add_item** (`cart_add`), **CartDrawer**; merge rule and `quantity_out_of_range` | 04 §4.1, api §3 |
| FR05 | **OrderService**, **price_cart**, **CheckoutView**; `place_order`; `PlatformSettings`; ETA = prep + travel | 03 §3.1, api §3 and §5, 07 §7.2 |
| FR06 | **OrderStateMachine**, **DeliveryProvider**, **SimulatedDeliveryProvider**, **TrackingView**; `transition`, `due_delivery_steps`, `eta_minutes` | 05, 03 §3.2 and §3.3, ADR-0010 |
| FR07 | **search_catalogue**, **SearchBar**, **FilterChips** | api §6, 04 §4.3 |
| FR08 | **Cart**, **set_quantity** (`cart_set_quantity`), **CartDrawer**, **CartRepository** | 04 §4.1, 06 §6.4.2 |
| FR09 | **PaymentMethod**, **luhn_valid**, **PaymentStep**; `card_expiry_valid`; no card data in the engine | api §3, ADR-0002 |
| FR10 | **OrderRepository**, **HistoryView**; `reorder` using `OrderLine.option_ids` | 06 §6.4.2, api §6 |
| FR11 | **AddressBook**, **AddressForm**; `validate_address`, `next_default_address` | 06 §6.4.2, api §3 |
| FR12 | **OrderStateMachine**, **TrackingView**; transitions T4, T5; `allowed_actions` | 05 §5.2, 03 §3.4 |
| FR13 | **OptionGroup**, **price_line**, **ItemCustomiserSheet**; `validate_option_selection` | 04 §4.1, api §6 |
| FR14 | **KitchenQueueView**, **OrderStateMachine**, **OrderEventBus**; `RejectionReason`; `getKitchenQueue` with four groups (CR-04) | 05 §5.4, 03 §3.2, ADR-0008 |
| FR15 | **KitchenQueueView**, **OrderStateMachine**, **OrderEventBus**; transitions T6, T7 | 05 §5.2, 03 §3.2 |
| FR16 | **MenuEditorView**, **CatalogService**; `validate_menu_item`, `build_menu_item`; line snapshots | api §3, 07 §7.3 |
| FR17 | **StallSettingsView**, **eta_minutes**; `open_state`, `validate_stall_settings` | api §5, 05 |
| FR18 | **AdminStallsView**, **CatalogService**; `createStall`, `setStallSuspended`, `assignStallOwner`; temporary password: `Account.must_change_password`, `changePassword` | api §3, 06 §6.4.3 |
| FR19 | **RatingPrompt**, **rank_stalls**; `rate`; `rating_total`, `rating_count` | api §3, 04 §4.1 |
| FR20 | **StaffAccountsView**, **AuthService**, **Permission**; staff account operations; session re-check; temporary password (`Account.must_change_password`) | api §2, 03 §3.6, ADR-0006 |
| FR21 | **SetupView**, **SampleCentreSeed**, **AuthService**; `getCentreStatus`, `setUpCentre`, `loadSampleCentre`, `getSampleLogins`, `removeSampleCentre`; `validate_centre_setup`, `can_load_sample`, `can_remove_sample`; `centre.reset` event | api §3 first run, 03 §3.7, 07 §7.4 |
| NFR01 | **ADR-0003**, **code splitting** | 06 §6.8, ADR-0003 |
| NFR02 | **ADR-0004**, **MotionSystem**; engine in a Web Worker | ADR-0004, ADR-0006 |
| NFR03 | **MotionSystem**, **design tokens** | ADR-0004, 06 §6.4.3 |
| NFR04 | **AuthService**, **PaymentStep**, **ADR-0002**; CSP and security headers in `vercel.json` | ADR-0002, ADR-0013, 06 §6.5 |
| NFR05 | **AccountStore**, **ProfileView**; `deleteAccount`, `anonymise_order` | api §3, 07 §7.2 |
| NFR06 | **CartRepository**, **schema validation** (`sanitize_cart`) | 06 §6.4.2, ADR-0007 |
| NFR07 | **layout tokens**; no SharedWorker | 06 §6.4.3, ADR-0006 |
| NFR08 | **CI pipeline**, **ADR-0001**; pure core | 06 §6.5, ADR-0001, ADR-0005 |
| NFR09 | **ADR-0002**, **deploy workflow**; Vercel static hosting | ADR-0002, ADR-0013, 06 §6.5 |
| NFR10 | **Money** (`Sen`), **formatMoney** (`format_myr`) | ADR-0009, 04 §4.2 |
| NFR11 | **OrderEventBus**, **DeliveryProvider**; version ordering | ADR-0008, api §4 |
| NFR12 | **AuthService**, **Permission** (`authorize`), **RouteGuard** | api §2, 05 §5.3, ADR-0005 |
| NFR13 | **ServiceWorker**, **OfflineBanner** | ADR-0011, 06 §6.5 |

Section references: 03 = [sequence diagrams](03-sequence-diagrams.md), 04 = [structural model](04-structural-model.md), 05 = [state machine](05-order-state-machine.md), 06 = [architecture](06-architecture.md), 07 = [data model](07-data-model.md), api = [engine contract](api/engine-api.md).

## 8.2 Catalogue names and their design counterparts

Where the catalogue uses a working name, the design name is given here so both can be searched.

| Catalogue name | Design name |
| --- | --- |
| `add_item` | `cart_add` in `fos-core` |
| `set_quantity` | `cart_set_quantity` in `fos-core` |
| `Money` | `Sen` newtype in `fos-core::money` |
| `formatMoney` | View helper that calls `format_myr` |
| `Permission` | `fos-core::permission`, function `authorize` |
| `OrderStateMachine` | `fos-core::state_machine` |
| `AccountStore`, `CartRepository`, `OrderRepository` | Typed stores of `IndexedDbRepository` |
| `schema validation` | `sanitize_cart` |
| `CI pipeline`, `deploy workflow` | GitHub Actions workflows (section 6.5) |

## 8.3 Design elements with no single requirement

| Element | Why it exists |
| --- | --- |
| `version` on orders and `version_conflict` | Safe concurrent edits from several tabs (ADR-0007); supports FR12, FR15 and NFR11 together |
| Idempotency key on `placeOrder` | Prevents duplicate orders on double tap; supports FR05 |
| `PlatformSettings.travel_minutes` | The "simulated travel time" in FR05 needs a home; one zone per AS-03 |
| `setSimulationSpeed` | Demonstrations and end-to-end tests of FR06 without waiting real minutes |

## 8.4 Use cases to design

The mapping from use cases UC-01 to UC-14 to engine operations, core functions and sequence diagrams is in [02-use-cases.md](02-use-cases.md) section 2.2.
