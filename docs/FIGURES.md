# Figures

*Companion to [../DEFENSIVE-PUBLICATION.md](../DEFENSIVE-PUBLICATION.md). All figures are
GitHub-renderable Mermaid. Defensive publication by Gus IT LLC (Florida, USA),
2026-06-25.*

---

## Figure 1 — Component architecture

A single assembler drives one uniform contract across four numbered tiers; the health
aggregator feeds the Tier-0 health endpoint.

```mermaid
flowchart TB
    subgraph ASM["Assembler (core mechanism)"]
        REG["Module Registry<br/>(lazy loaders)"]
        TOPO["Topological Sort<br/>(dependency DAG)"]
        VAL["Requirement Validator<br/>(fail-fast)"]
        LIFE["Lifecycle Driver<br/>register → bootstrap → shutdown"]
        HAGG["Health Aggregator<br/>(per-module rollup)"]
    end

    subgraph T0["Tier 0 — Bare Kernel (operable, no AI, no domains)"]
        K1["config"]
        K2["registry"]
        K3["event bus"]
        K4["scheduler"]
        K5["health endpoint /health"]
    end

    subgraph T1["Tier 1 — OS / Policy Services"]
        S1["database"]
        S2["auth"]
        S3["audit"]
        S4["access-gate / policy"]
    end

    subgraph T2["Tier 2 — AI-Inference Runtime (own tier)"]
        P1["token / LLM router"]
        P2["tool executor"]
        P3["persona runtime"]
    end

    subgraph T3["Tier 3 — Optional Business Domains"]
        D1["crm"]
        D2["comms"]
        D3["documents"]
    end

    REG --> TOPO --> VAL --> LIFE
    LIFE --> T0 --> T1 --> T2 --> T3
    T0 --> HAGG
    T1 --> HAGG
    T2 --> HAGG
    T3 --> HAGG
    HAGG --> K5
```

---

## Figure 2 — Boot state machine

The `TIER0_READY` state is the verified-operable barrier reached before any AI or domain
logic; later-tier faults route to `ISOLATE`, not to process exit.

```mermaid
stateDiagram-v2
    [*] --> DISCOVER: collect enabled module ids
    DISCOVER --> SORT: build dependency DAG
    SORT --> CYCLE_ABORT: cycle detected
    SORT --> VALIDATE: acyclic
    VALIDATE --> DEP_ABORT: required dep unmet (fail-fast)
    VALIDATE --> TIER0: all required deps present

    TIER0 --> TIER0_READY: register+bootstrap Tier 0, /health answers
    note right of TIER0_READY
      VERIFIED-OPERABLE
      no AI, no domains loaded
    end note

    TIER0_READY --> TIER1: load OS/policy services
    TIER1 --> TIER2: load AI-inference runtime (own tier)
    TIER2 --> TIER3: load optional business domains
    TIER3 --> RUNNING

    TIER1 --> ISOLATE: module register/bootstrap fails
    TIER2 --> ISOLATE: module register/bootstrap fails
    TIER3 --> ISOLATE: module register/bootstrap fails
    ISOLATE --> RUNNING: quarantine module, lower tiers stay up

    RUNNING --> [*]: shutdown (reverse order)
    CYCLE_ABORT --> [*]
    DEP_ABORT --> [*]
```

---

## Figure 3 — Data model

A domain module owns exactly one Postgres schema bound to its id (identity-bound
isolation). A `BOOT_RUN` records `tier0_ready_ms` — the verified-operable barrier — and
per-module load outcomes including `isolated`.

```mermaid
erDiagram
    MODULE ||--o{ DEPENDENCY : "declares"
    MODULE ||--|| TIER : "assigned-to"
    MODULE ||--o| DOMAIN_SCHEMA : "owns (domains only)"
    MODULE ||--o{ HEALTH_SAMPLE : "emits"
    BOOT_RUN ||--o{ HEALTH_SAMPLE : "captures"
    BOOT_RUN ||--o{ MODULE_LOAD : "records"
    MODULE ||--o{ MODULE_LOAD : "loaded-as"

    MODULE {
        string id PK
        string category
        int tier
        string[] requires
        string[] optional
        string config_schema
    }
    DEPENDENCY {
        string from_module FK
        string to_module FK
        string kind "required|optional"
    }
    TIER {
        int tier PK
        string name
        bool operable_without_ai
    }
    DOMAIN_SCHEMA {
        string module_id FK
        string pg_schema "bound to module id"
        bool isolated
    }
    HEALTH_SAMPLE {
        string sample_id PK
        string module_id FK
        string boot_run_id FK
        string status "ok|degraded|down|unknown"
        timestamp captured_at
    }
    BOOT_RUN {
        string boot_run_id PK
        timestamp started_at
        int tier0_ready_ms
        string outcome "running|aborted|degraded"
    }
    MODULE_LOAD {
        string module_id FK
        string boot_run_id FK
        int load_order
        string phase_reached "registered|bootstrapped|isolated|failed"
    }
```

---

## Figure 4 — Worked example (sequence)

An AI-provider outage isolates Tier 2 while Tier 0/1/3 stay operable and the health
endpoint pinpoints the failed subsystem.

```mermaid
sequenceDiagram
    participant Op as Operator
    participant ASM as Assembler
    participant T0 as Tier 0 (kernel)
    participant T1 as Tier 1 (OS/policy)
    participant T2 as Tier 2 (AI runtime)
    participant T3 as Tier 3 (domains)
    participant H as Health endpoint

    Op->>ASM: boot(config)
    ASM->>ASM: topologicalSort() — acyclic ✓
    ASM->>ASM: validateRequirements() — all required deps present ✓
    ASM->>T0: register + bootstrap (config, bus, scheduler, health)
    T0-->>ASM: ready
    ASM->>H: expose /health
    Note over ASM,H: VERIFIED-OPERABLE barrier<br/>no AI, no domains loaded
    Op->>H: GET /health
    H-->>Op: { status: "ok", modules: { config: ok, bus: ok, ... } }

    ASM->>T1: register + bootstrap (database, auth, audit)
    T1-->>ASM: ready
    ASM->>T2: bootstrap AI runtime
    T2-->>ASM: THROW — provider credential validation failed
    ASM->>ASM: isolate(ai-runtime) — quarantine, mark degraded
    Note over ASM,T2: kernel NOT killed — Tier 0/1 stay up

    ASM->>T3: register + bootstrap (crm, comms, documents)
    T3-->>ASM: ready (no AI dependency required)
    Op->>H: GET /health
    H-->>Op: { status: "degraded", modules: { ai-runtime: down, crm: ok, ... } }
    Note over Op,H: Operator sees the EXACT failed subsystem —<br/>platform keeps serving non-AI features
```
