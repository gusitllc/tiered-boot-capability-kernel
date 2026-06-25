# Reference Implementation (`src/`)

*Illustrative, clean-room reference for
[../DEFENSIVE-PUBLICATION.md](../DEFENSIVE-PUBLICATION.md). Defensive publication by
Gus IT LLC (Florida, USA), 2026-06-25. AGPL-3.0-or-later.*

## What this shows

This is a minimal, dependency-light (Node standard library only) implementation of the
**tiered-boot capability kernel** described in the whitepaper. It reduces the disclosed
combination to practice:

- **One uniform lifecycle contract** across all module classes
  (`{id, category, requires, optional, register, bootstrap, shutdown, health}`).
- **Topological, fail-fast boot** — the assembler refuses to start when a *required*
  dependency is unmet, surfacing all unmet deps before any side effect, and rejects a
  required dependency that points "upward" to a higher tier.
- **Numbered capability tiers** — Tier 0 (kernel) becomes **verified-operable before any
  AI or domain module loads**; the **AI runtime is its own Tier 2**.
- **Later-tier fault isolation** — a broken Tier-2 (AI) or Tier-3 (domain) module is
  *quarantined* so the kernel stays up and health-reporting.
- **Worst-case-monotone aggregated health** rollup.

## Files

| File | Purpose |
|---|---|
| `assembler.js` | The boot assembler: topological sort, fail-fast validation, tier-ordered load, isolation, health aggregation, reverse shutdown. |
| `modules.js` | A synthetic 12-module, 4-tier platform with a deliberately broken AI module and a broken domain. |
| `demo.js` | Executable demo + self-check; asserts the invariants and exits non-zero on violation. |

## How to run

No dependencies to install. With Node.js 16+:

```bash
node src/demo.js
```

Expected: the log shows Tier-0 reaching `VERIFIED-OPERABLE` *before* the AI runtime is
touched, the broken AI runtime and broken domain being **ISOLATED** (kernel stays up),
the healthy domains loading anyway, a `degraded` health rollup with the kernel `ok`, a
**fail-fast** refusal on an unmet dependency, and a clean happy-path boot. The process
exits `0` only if every invariant (R3, R4, R5, R6, R7) holds.

## Disclaimer

This code is **illustrative and clean-room**. It is not the production implementation of
any deployed platform, reproduces no proprietary source, and contains **no secrets,
credentials, hostnames, cluster identifiers, or business logic**. It is published as
enabling prior art, not as a production-ready library.
