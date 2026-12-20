# System design

System models and architecture for the Food Ordering System, following Sommerville, *Software Engineering* (10th ed.), chapters 5 (system modelling), 6 (architectural design) and 7 (design and implementation). Every diagram is Mermaid, so it renders on GitHub and changes are reviewed as text.

The design realises the requirements catalogue in `docs/requirements/requirements.yml`. Each document names the requirements it serves, and [08-traceability.md](08-traceability.md) collects the links.

## At a glance

The whole system runs in the browser and is served as static files from Vercel (NFR09, ADR-0013). React views call an order engine through one typed interface. The engine's rules are a pure Rust library compiled to WebAssembly; a TypeScript host in a Web Worker stores data in IndexedDB and tells other tabs about changes over a BroadcastChannel.

```mermaid
flowchart LR
    V["React views"] -- "OrderEngine" --> H["Engine host<br/>(Web Worker)"]
    H -- "FosCore" --> C["fos-core<br/>(Rust → WASM)"]
    H <--> D[("IndexedDB")]
    H <--> B{{"BroadcastChannel"}}
    B <--> T["Other tabs"]
```

## Documents

| # | Document | Sommerville | Contents |
| --- | --- | --- | --- |
| 1 | [Context model](01-context-model.md) | §5.1 | System boundary, actors, external systems, process context |
| 2 | [Use cases (design view)](02-use-cases.md) | §5.2.1 | Use case diagram with system actors; how each use case is realised |
| 3 | [Sequence diagrams](03-sequence-diagrams.md) | §5.2.2 | Place order, kitchen moves, simulated delivery, cancel race, sign in, staff removal |
| 4 | [Structural model](04-structural-model.md) | §5.3 | Domain class diagram, engine classes and ports, view components |
| 5 | [Order state machine](05-order-state-machine.md) | §5.4 | States, transition table, role permissions, kitchen view states |
| 6 | [Architecture](06-architecture.md) | ch. 6 | Drivers, patterns, container, component and deployment views, evolution, NFR mapping, risks |
| 7 | [Data model](07-data-model.md) | §5.3, §7.1 | ER diagram, IndexedDB stores, transactions, seed data |
| 8 | [Traceability](08-traceability.md) | §4.4 | Requirement to design element |
| | [Engine contract](api/engine-api.md) and [`engine-api.ts`](api/engine-api.ts) | §7.1 (interface design) | The interface views and engine build against |
| | [Architecture decision records](adr/README.md) | ch. 6 | ADR-0001 to ADR-0013 |

## Changing the design

A change to the engine contract starts with a pull request that edits `api/engine-api.ts`, before any code. A change that reverses an accepted decision adds a new ADR that supersedes the old one. Diagrams and tables are updated in the same pull request as the change they describe.
