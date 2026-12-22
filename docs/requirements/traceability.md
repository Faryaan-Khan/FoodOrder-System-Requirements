# Traceability matrix

Part of the [Food Ordering System requirements](README.md). Generated from [`requirements.yml`](requirements.yml) by [`tools/trace.py`](tools/trace.py); do not edit by hand. Catalogue version 1.10.0, baseline 2026-12-20.

Traceability links each requirement back to where it came from and forward to the use cases, GitHub issues, design elements and tests that realise and verify it (Sommerville, *Software Engineering*, 10th ed., §4.6.2). Design elements and test identifiers are defined in `docs/design/` and `docs/testing/`.

## 1. Forward traceability

| Requirement | Title | Priority | Source | Use cases | Issue | Design | Tests | Release | Status |
|---|---|---|---|---|---|---|---|---|---|
| [FR01](srs.md#fr01) | User registration and sign in | must | Assumed persona sessions (C1, C2); original issue #1 | UC-01 | [#1](https://github.com/faryaan-khan/foodorder-system-requirements/issues/1) | AuthService, AccountStore, SignInView, RegisterView | UT-AUTH-01, UT-AUTH-02, CT-AUTH-01, ST-01, UAT-10 | v0.4.0 | baselined |
| [FR02](srs.md#fr02) | Stall list ordered by rating | must | Assumed persona sessions (C1, C3); original issue #2 | UC-02 | [#2](https://github.com/faryaan-khan/foodorder-system-requirements/issues/2) | CatalogService, rank_stalls, StallListView | UT-CORE-01, CT-BROWSE-01, ST-02, UAT-01 | v0.3.0 | baselined |
| [FR03](srs.md#fr03) | View stall menu | must | Assumed persona sessions (C1, C2, C3); original issue #3 | UC-03 | [#3](https://github.com/faryaan-khan/foodorder-system-requirements/issues/3) | CatalogService, MenuView, MenuItemCard | CT-BROWSE-02, ST-02, UAT-01 | v0.3.0 | baselined |
| [FR04](srs.md#fr04) | Add items to cart | must | Assumed persona sessions (C1, C2); original issue #4 | UC-04 | [#4](https://github.com/faryaan-khan/foodorder-system-requirements/issues/4) | Cart, add_item, CartDrawer | UT-CORE-02, UT-CORE-03, CT-CART-01, ST-03 | v0.5.0 | baselined |
| [FR05](srs.md#fr05) | Place order | must | Assumed persona sessions (C1, C2, C3); original issue #5 | UC-05 | [#5](https://github.com/faryaan-khan/foodorder-system-requirements/issues/5) | OrderService, price_cart, CheckoutView | UT-CORE-04, CT-CHECKOUT-01, ST-03, CT-ENG-01, UAT-01 | v0.5.0 | changed |
| [FR06](srs.md#fr06) | Track order status | must | Assumed persona sessions (C1, C3); original issue #6 | UC-06 | [#6](https://github.com/faryaan-khan/foodorder-system-requirements/issues/6) | OrderStateMachine, DeliveryProvider, SimulatedDeliveryProvider, TrackingView | UT-CORE-05, UT-CORE-06, CT-TRACK-01, ST-04, AT-14, CT-ENG-01, UAT-02 | v0.6.0 | changed |
| [FR07](srs.md#fr07) | Search and filter | should | Assumed persona sessions (C2, C3); assumed workshop (W1) | UC-02 | [#7](https://github.com/faryaan-khan/foodorder-system-requirements/issues/7) | search_catalogue, SearchBar, FilterChips | UT-CORE-07, CT-BROWSE-03 | v0.3.0 | baselined |
| [FR08](srs.md#fr08) | Edit cart | must | Assumed persona sessions (C1, C2); assumed paper prototype walkthrough (P1) | UC-04 | [#8](https://github.com/faryaan-khan/foodorder-system-requirements/issues/8) | Cart, set_quantity, CartDrawer, CartRepository | UT-CORE-03, CT-CART-02, UAT-06, UT-WEB-01 | v0.5.0 | baselined |
| [FR09](srs.md#fr09) | Simulated payment | must | Requirements validation (realism check V-07) | UC-05 | [#9](https://github.com/faryaan-khan/foodorder-system-requirements/issues/9) | PaymentMethod, luhn_valid, PaymentStep | UT-CORE-08, CT-CHECKOUT-02, ST-03, UAT-01 | v0.5.0 | baselined |
| [FR10](srs.md#fr10) | Order history and reorder | should | Assumed persona session (C2) | UC-08 | [#10](https://github.com/faryaan-khan/foodorder-system-requirements/issues/10) | OrderRepository, HistoryView | CT-TRACK-02, ST-05, UAT-07 | v0.6.0 | baselined |
| [FR11](srs.md#fr11) | Delivery addresses | must | Assumed persona sessions (C1, C3) | UC-09 | [#11](https://github.com/faryaan-khan/foodorder-system-requirements/issues/11) | AddressBook, AddressForm | UT-ACC-01, CT-ACC-01, CT-CHECKOUT-01, UAT-01, UAT-10 | v0.4.0 | baselined |
| [FR12](srs.md#fr12) | Cancel order | could | Assumed persona session (R1) | UC-07 | [#12](https://github.com/faryaan-khan/foodorder-system-requirements/issues/12) | OrderStateMachine, TrackingView | UT-CORE-05, CT-TRACK-03, UAT-06 | v0.6.0 | baselined |
| [FR13](srs.md#fr13) | Customise a menu item | must | Assumed persona session (C2) | UC-03, UC-04 | [#24](https://github.com/faryaan-khan/foodorder-system-requirements/issues/24) | OptionGroup, price_line, ItemCustomiserSheet | UT-CORE-10, CT-CART-03, ST-03, UAT-01 | v0.5.0 | proposed |
| [FR14](srs.md#fr14) | Kitchen order queue | must | Assumed persona session (K1) | UC-10 | [#25](https://github.com/faryaan-khan/foodorder-system-requirements/issues/25) | KitchenQueueView, OrderStateMachine, OrderEventBus | UT-CORE-11, CT-KITCHEN-01, ST-09, CT-TRACK-01, UAT-04, CT-KITCHEN-02 | v0.6.0 | changed |
| [FR15](srs.md#fr15) | Kitchen status updates | must | Assumed persona session (K1) | UC-10, UC-06 | [#26](https://github.com/faryaan-khan/foodorder-system-requirements/issues/26) | KitchenQueueView, OrderStateMachine, OrderEventBus | UT-CORE-05, CT-KITCHEN-02, ST-09, UAT-02, UAT-04 | v0.6.0 | proposed |
| [FR16](srs.md#fr16) | Menu and availability management | should | Assumed persona session (R1) | UC-11 | [#27](https://github.com/faryaan-khan/foodorder-system-requirements/issues/27) | MenuEditorView, CatalogService | CT-REST-01, ST-10, UAT-05 | v1.0.0 | proposed |
| [FR17](srs.md#fr17) | Opening hours and preparation time | should | Assumed persona session (R1) | UC-11 | [#28](https://github.com/faryaan-khan/foodorder-system-requirements/issues/28) | StallSettingsView, eta_minutes | UT-CORE-12, CT-REST-02, UAT-05, UT-CORE-06 | v1.0.0 | proposed |
| [FR18](srs.md#fr18) | Stall administration | could | Assumed persona session (A1) | UC-12 | [#29](https://github.com/faryaan-khan/foodorder-system-requirements/issues/29) | AdminStallsView, CatalogService | CT-ADMIN-01, UAT-09, UT-AUTH-05 | v1.0.0 | changed |
| [FR19](srs.md#fr19) | Rate a delivered order | should | Assumed persona session (C1) | UC-13 | [#30](https://github.com/faryaan-khan/foodorder-system-requirements/issues/30) | RatingPrompt, rank_stalls | UT-CORE-13, CT-TRACK-04, UAT-07 | v1.0.0 | proposed |
| [FR20](srs.md#fr20) | Stall staff accounts | should | Assumed persona sessions (R1, K1) | UC-11 | [#35](https://github.com/faryaan-khan/foodorder-system-requirements/issues/35) | StaffAccountsView, AuthService, Permission | CT-REST-03, UT-AUTH-04, UT-AUTH-05 | v1.0.0 | changed |
| [FR21](srs.md#fr21) | First-run set-up and sample centre | must | Project owner's decision (CR-05); conflict CF-06 | UC-15 | [#52](https://github.com/faryaan-khan/foodorder-system-requirements/issues/52) | SetupView, SampleCentreSeed, AuthService | CT-SETUP-01, CT-SETUP-02, UT-AUTH-05, ST-13, UAT-09 | v0.4.0 | proposed |
| [FR22](srs.md#fr22) | English and Bahasa Melayu | should | Project owner's request (CR-08) | all | [#79](https://github.com/faryaan-khan/foodorder-system-requirements/issues/79) | I18nProvider, LanguageSwitch | UT-WEB-02, CT-I18N-01, AT-15, UT-WEB-03 | v0.5.0 | proposed |
| [NFR01](srs.md#nfr01) | Load performance | must | Assumed workshop (W1); assumed persona session (C3, slow mobile data) | UC-02, UC-03 | [#13](https://github.com/faryaan-khan/foodorder-system-requirements/issues/13) | ADR-0003, code splitting | PT-01, PT-02 | v1.0.0 | baselined |
| [NFR02](srs.md#nfr02) | Responsiveness and smooth motion | must | Assumed workshop (W1); design direction | UC-03, UC-04, UC-06 | [#14](https://github.com/faryaan-khan/foodorder-system-requirements/issues/14) | ADR-0004, MotionSystem | PT-03, AT-05, AT-09 | v1.0.0 | baselined |
| [NFR03](srs.md#nfr03) | Accessibility | must | WCAG 2.2 (D3); assumed persona session (C3) | all | [#15](https://github.com/faryaan-khan/foodorder-system-requirements/issues/15) | MotionSystem, design tokens | AT-01, AT-02, UAT-03, AT-03, AT-04, AT-06, AT-07, AT-08, AT-11, AT-12, AT-13, AT-14, VT-02 | v1.0.0 | baselined |
| [NFR04](srs.md#nfr04) | Security of credentials and payment data | must | OWASP ASVS 4.0 level 1 (D4) | UC-01, UC-05 | [#16](https://github.com/faryaan-khan/foodorder-system-requirements/issues/16) | AuthService, PaymentStep, ADR-0002 | UT-AUTH-02, ST-06, CT-CHECKOUT-02, CT-SETUP-02, ST-13, UT-AUTH-05 | v0.5.0 | changed |
| [NFR05](srs.md#nfr05) | Personal data protection | must | Personal Data Protection Act 2010, Malaysia (D2) | UC-01, UC-14 | [#17](https://github.com/faryaan-khan/foodorder-system-requirements/issues/17) | AccountStore, ProfileView | CT-ACC-02, CT-AUTH-01, UAT-10 | v0.4.0 | baselined |
| [NFR06](srs.md#nfr06) | Reliability of the cart | should | Assumed paper prototype walkthrough (P1) | UC-04 | [#18](https://github.com/faryaan-khan/foodorder-system-requirements/issues/18) | CartRepository, schema validation | UT-WEB-01, UAT-08 | v0.5.0 | baselined |
| [NFR07](srs.md#nfr07) | Portability and responsive layout | must | Assumed workshop (W1) | all | [#19](https://github.com/faryaan-khan/foodorder-system-requirements/issues/19) | layout tokens | ST-07, AT-10, AT-13, VT-01 | v1.0.0 | baselined |
| [NFR08](srs.md#nfr08) | Maintainability | must | Assumed workshop (W1); course brief (D1) | none (process) | [#20](https://github.com/faryaan-khan/foodorder-system-requirements/issues/20) | CI pipeline, ADR-0001 | CI-01, CI-02 | v0.2.0 | baselined |
| [NFR09](srs.md#nfr09) | Free, static hosting | must | Project constraint (zero budget); assumed workshop (W1) | none (deployment) | [#21](https://github.com/faryaan-khan/foodorder-system-requirements/issues/21) | ADR-0002, deploy workflow | ST-08 | v0.2.0 | changed |
| [NFR10](srs.md#nfr10) | Localisation for Malaysia | should | Assumed persona sessions (C1, C2, C3) | UC-03, UC-04, UC-05 | [#22](https://github.com/faryaan-khan/foodorder-system-requirements/issues/22) | Money, formatMoney | UT-CORE-09, UT-CORE-04 | v0.3.0 | baselined |
| [NFR11](srs.md#nfr11) | Timeliness of order events | must | Assumed persona session (K1); conflict CF-04 | UC-06, UC-10 | [#31](https://github.com/faryaan-khan/foodorder-system-requirements/issues/31) | OrderEventBus, DeliveryProvider | ST-09, PT-04, CT-ENG-01, UAT-02, UT-CORE-14 | v0.6.0 | proposed |
| [NFR12](srs.md#nfr12) | Role-based access control | must | Assumed persona session (A1); OWASP ASVS 4.0 level 1 (D4) | UC-10, UC-11, UC-12 | [#32](https://github.com/faryaan-khan/foodorder-system-requirements/issues/32) | AuthService, Permission, RouteGuard | UT-AUTH-03, CT-AUTH-02, ST-06, CT-ENG-02, UAT-04, UT-AUTH-04 | v0.6.0 | proposed |
| [NFR13](srs.md#nfr13) | Availability and offline start | should | Assumed persona session (C1); NFR09 | UC-02, UC-03 | [#33](https://github.com/faryaan-khan/foodorder-system-requirements/issues/33) | ServiceWorker, OfflineBanner | ST-11, UAT-08 | v1.0.0 | proposed |
| [NFR14](srs.md#nfr14) | Complete translations | should | Project owner's request (CR-08); WCAG 2.2 (D3) | all | [#80](https://github.com/faryaan-khan/foodorder-system-requirements/issues/80) | messages.en.json, messages.ms.json, i18n key check | UT-WEB-03, AT-16 | v1.0.0 | proposed |

## 2. Use cases to requirements

| Use case | Requirements |
|---|---|
| [UC-01 Register and sign in](use-cases.md#uc-01-register-and-sign-in) | FR01, NFR04, NFR05 |
| [UC-02 Browse and search stalls](use-cases.md#uc-02-browse-and-search-stalls) | FR02, FR07, NFR01, NFR13 |
| [UC-03 View menu and customise item](use-cases.md#uc-03-view-menu-and-customise-item) | FR03, FR13, NFR01, NFR02, NFR10, NFR13 |
| [UC-04 Manage cart](use-cases.md#uc-04-manage-cart) | FR04, FR08, FR13, NFR02, NFR06, NFR10 |
| [UC-05 Check out and pay](use-cases.md#uc-05-check-out-and-pay) | FR05, FR09, NFR04, NFR10 |
| [UC-06 Track order](use-cases.md#uc-06-track-order) | FR06, FR15, NFR02, NFR11 |
| [UC-07 Cancel order](use-cases.md#uc-07-cancel-order) | FR12 |
| [UC-08 View history and reorder](use-cases.md#uc-08-view-history-and-reorder) | FR10 |
| [UC-09 Manage delivery addresses](use-cases.md#uc-09-manage-delivery-addresses) | FR11 |
| [UC-10 Process incoming orders](use-cases.md#uc-10-process-incoming-orders) | FR14, FR15, NFR11, NFR12 |
| [UC-11 Manage menu, hours and staff](use-cases.md#uc-11-manage-menu-hours-and-staff) | FR16, FR17, FR20, NFR12 |
| [UC-12 Manage stalls](use-cases.md#uc-12-manage-stalls) | FR18, NFR12 |
| [UC-13 Rate delivered order](use-cases.md#uc-13-rate-delivered-order) | FR19 |
| [UC-14 Delete account](use-cases.md#uc-14-delete-account) | NFR05 |
| [UC-15 Set up the hawker centre](use-cases.md#uc-15-set-up-the-hawker-centre) | FR21 |
| Every use case | FR22, NFR03, NFR07, NFR14 |

## 3. Requirement dependencies

A row depends on each column marked **D**. Read across to see what a requirement needs; read down to see what a change would affect.

| | FR01 | FR02 | FR03 | FR04 | FR05 | FR06 | FR08 | FR09 | FR11 | FR13 | FR14 | FR15 | FR18 | NFR06 | NFR09 | NFR10 | NFR12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FR03 |  | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR04 |  |  | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR05 | D |  |  | D |  |  |  | D | D |  |  |  |  |  |  |  |  |
| FR06 |  |  |  |  | D |  |  |  |  |  | D | D |  |  |  |  |  |
| FR07 |  | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR08 |  |  |  | D |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR09 |  |  |  | D |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR10 |  |  |  |  | D |  |  |  |  |  |  |  |  |  |  |  |  |
| FR11 | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR12 |  |  |  |  |  | D |  |  |  |  |  |  |  |  |  |  |  |
| FR13 |  |  | D | D |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR14 |  |  |  |  | D |  |  |  |  |  |  |  |  |  |  |  | D |
| FR15 |  |  |  |  |  |  |  |  |  |  | D |  |  |  |  |  |  |
| FR16 |  |  | D |  |  |  |  |  |  | D |  |  |  |  |  |  | D |
| FR17 |  | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  | D |
| FR18 |  | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  | D |
| FR19 |  | D |  |  |  | D |  |  |  |  |  |  |  |  |  |  |  |
| FR20 |  |  |  |  |  |  |  |  |  |  |  |  | D |  |  |  | D |
| FR21 | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| FR22 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | D |  |
| NFR04 | D |  |  |  |  |  |  | D |  |  |  |  |  |  |  |  |  |
| NFR05 | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| NFR06 |  |  |  |  |  |  | D |  |  |  |  |  |  |  |  |  |  |
| NFR11 |  |  |  |  |  | D |  |  |  |  | D | D |  |  |  |  |  |
| NFR12 | D |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| NFR13 |  |  |  |  |  |  |  |  |  |  |  |  |  | D | D |  |  |
| NFR14 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | D |  |

## 4. Coverage

| Measure | Value |
|---|---|
| Requirements | 36 (22 functional, 14 non-functional) |
| MoSCoW | must 23, should 11, could 2, wont 0 |
| Linked to a use case | 36 of 36 |
| Linked to a GitHub issue | 36 of 36 |
| Linked to at least one test | 36 of 36 |
| Per release | v0.2.0 2, v0.3.0 4, v0.4.0 4, v0.5.0 8, v0.6.0 7, v1.0.0 11 |
