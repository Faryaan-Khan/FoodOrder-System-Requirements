# ADR-0004: Motion system on the compositor, respecting reduced motion

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR02, NFR03

## Context

Motion is central to the product's design direction, but NFR02 requires interactions within 200 ms (INP) and 60 fps animation, and NFR03 requires that reduced-motion settings leave no movement beyond fades.

## Decision

- A shared `MotionSystem` module provides duration and easing tokens and the only animation helpers views use.
- Animate only `transform` and `opacity` on the main thread. Layout-affecting properties are never animated.
- Use Motion (Framer Motion) for component transitions and GSAP for scroll-linked and timeline sequences, as the design spec chooses. Any CPU-heavy effect (such as a simulation) runs in a worker or on the GPU, never on the main thread.
- When `prefers-reduced-motion: reduce` is set, the `MotionSystem` swaps every movement for a fade or an instant change.
- All engine work runs in a Web Worker (ADR-0006), so animations never wait on storage or hashing.

## Consequences

- One place to tune or disable motion.
- Designers' effects must be expressible with transform and opacity, or justified as GPU or worker work.

## Alternatives considered

- CSS-only animation: rejected; too limited for the shared timelines the design needs.
- Animating layout (width, height, top): rejected; causes jank on mid-range phones.
