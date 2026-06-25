# Prior-Art Landscape

*Companion to [../DEFENSIVE-PUBLICATION.md](../DEFENSIVE-PUBLICATION.md). Defensive
publication by Gus IT LLC (Florida, USA), 2026-06-25.*

This document expands the prior-art treatment in the whitepaper (§4, §5, Appendix A).
It synthesizes what is **well-trodden** versus what is **candidate-novel as a
combination**, restates the delta table, and gives an explicit honesty attestation.

---

## 1. Well-trodden art (NOT claimed as novel)

| Area | Representative sources | What they establish |
|---|---|---|
| Declarative dependency boot | OSGi Declarative Services, Eclipse Equinox, ABP Framework `[DependsOn]`, Spring Boot `@AutoConfigureAfter`/`@ConditionalOn…` | Modules/components declare required/provided capabilities; the runtime orders initialization by the declared dependency graph. |
| Aggregated health endpoints | Spring Boot Actuator `/health`, Kubernetes probes | A single endpoint rolls up the health of constituent components. |
| Numbered/staged init | SysV runlevels, systemd targets, US 5,379,431 (staged IPL) | Bring a system to a numbered stage where a defined set of units is active; gate later stages on earlier ones. |
| Microkernel + service isolation | Mach, L4, MINIX 3, Erlang/OTP supervision trees | A minimal operable core; non-core services are separable and a failing one is restarted/quarantined without killing the core. |
| Liveness vs readiness | Kubernetes liveness/readiness probes, init containers | A process can be *alive* before it is *ready to serve*. |
| AI-platform framing | AIOS (LLM-as-OS, COLM 2025); microkernel-for-AI-agents articles | The notion of an "operating system" abstraction for AI agents — but typically LLM-*centric*. |

Each of these is a deliberate building block, named so this disclosure is understood as
a **combination over known art**, not a claim *ex nihilo*.

---

## 2. Candidate-novel as a combination (the subject of this disclosure)

1. **One identical lifecycle contract across module classes** — the *same*
   `{id, category, requires, optional, register, bootstrap, shutdown, health, emits,
   listens, config}` is implemented by OS-service modules, the AI-inference runtime, and
   business-domain modules. The AI layer is not special-cased.
2. **Topological fail-fast boot** — the assembler refuses to proceed when any *required*
   dependency is unmet, surfacing *all* unmet deps in one pass *before* any side effect,
   rather than crashing later or booting half-formed.
3. **Tier-0-operable-before-AI** — a first tier instantiates a kernel that serves an
   aggregated health endpoint and is fully operable/manageable with *zero* AI and *zero*
   domain logic, and this verified-operable state is recorded before any higher tier
   loads.
4. **AI-runtime-as-its-own-tier** — the AI-inference runtime is an explicit, distinct
   tier (Tier 2) gated above OS/policy services (Tier 1) and below optional business
   domains (Tier 3), with later-tier fault isolation that keeps the kernel up.
5. **Identity-bound schema isolation** — each domain module owns a Postgres schema named
   for and isolated to its module id, so domain data isolation tracks module identity.

---

## 3. Prior-art delta table

| Prior source | What it has | What it LACKS | What THIS adds |
|---|---|---|---|
| OSGi / Equinox DS | Declarative required/provided services; per-component lifecycle | Numbered platform tiers; an AI-runtime tier; an operable-Tier-0-before-AI guarantee | One contract spanning OS + AI runtime + domains, AI-runtime as a gated tier |
| ABP `[DependsOn]` | Declared module dependency ordering | Tier-0-without-domains; AI-runtime tier; failure isolation (it aborts the app) | Fail-fast topological boot + operable Tier-0 + later-tier isolation |
| Spring Boot + Actuator | Conditional ordering; aggregated `/health` | Explicit capability tiers; operable-before-AI; AI modeled as a tier | A health rollup that reaches verified-operable *before* the AI tier loads |
| systemd targets / runlevels | Numbered staged bring-up | App module-graph granularity; AI-runtime tier; per-module health contract; domain isolation | Application tiers with an AI tier and a per-module `health()` rollup |
| US 5,379,431 (staged IPL) | Staged load + stage gating | AI semantics; uniform app contract; later-tier isolation by declared deps | AI-platform tier semantics + declared-dependency fail-fast + isolation |
| Microkernel OS / OTP | Minimal operable core; isolate failing services | AI-agent module-graph specialization; AI-runtime as a named tier between OS and domains | The combination, specialized to an AI platform |
| AIOS (LLM-as-OS) | AI-platform framing; LLM-centric kernel | Operability *without* the LLM; AI-layer fault isolation | Inverts it: OS operable without the LLM; LLM is a gated, isolatable tier |

---

## 4. Why publish rather than patent

An independent prior-art screen rated the combination borderline-to-weak for patenting
(US ≈ 28/100; DE/EPO ≈ 18/100) precisely because the ingredients are old and close art
(OSGi/ABP + systemd-target/staged-IPL) makes the AI-runtime-as-a-late-tier reading
"familiar elements, predictable result." Given (a) little durable trade secret — a boot
assembler is inspectable from any deployed system — and (b) a real risk of a competitor
patenting the same combination and asserting it, the rational, honest move is a
**defensive publication**: timestamp the combination as public prior art, preserve
freedom-to-operate, and release it open-source under AGPL-3.0-or-later with an express patent
grant.

---

## 5. Honesty attestation

The searches behind this document are **directional, not exhaustive.** They reflect a
good-faith review of widely known modular-systems, init-system, microkernel, and
AI-platform literature as of **2026-06-25**. No representation is made that every
relevant patent, product, or publication has been examined. Where prior art is close,
this document says so plainly (see §15 of the whitepaper). The combination is published
*because* the individual ingredients are well-trodden — establishing public prior art is
the correct response, not an overclaim of novelty.
