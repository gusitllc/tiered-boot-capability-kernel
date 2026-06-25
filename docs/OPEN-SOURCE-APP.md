# Planned Open-Source Reference App

*Companion to [../DEFENSIVE-PUBLICATION.md](../DEFENSIVE-PUBLICATION.md). Defensive
publication by Gus IT LLC (Florida, USA), 2026-06-25.*

This document sketches the small open-source reference application that this repository
is intended to seed — "ultimately one open-source app per article." It is a *plan*, not
a shipped product; the `src/` directory already contains the core assembler that the app
would build on.

---

## 1. What it does

**`tierboot-demo`** is a tiny, self-contained web app that makes the tiered-boot
guarantee *visible*:

1. Boots a synthetic 12–20-module platform through the assembler (`src/assembler.js`).
2. Renders a live **tier-health dashboard** where Tier-0 turns green *before* the AI tier
   is even loaded — demonstrating "operable before intelligent."
3. Exposes a **fault-injection panel**: click to crash a chosen Tier-2 ("AI") or Tier-3
   ("domain") module and watch the kernel stay up and the rollup degrade — not die.
4. Serves a real aggregated `/health` endpoint and a `/boot-runs` ledger of past boots
   with their `tier0_ready_ms`.

It teaches the invention by letting an architect *see* the verified-operable barrier and
later-tier isolation in their browser, with no proprietary platform involved.

---

## 2. Minimal architecture

```mermaid
flowchart LR
    subgraph App["tierboot-demo (single Node process)"]
        ASM["assembler.js<br/>(this repo's core)"]
        MODS["synthetic modules<br/>(4 tiers, incl. broken AI + domain)"]
        API["HTTP API<br/>/health, /boot-runs, /inject-fault"]
        UI["static dashboard<br/>(vanilla JS, no framework)"]
    end
    LEDGER[("boot-run ledger<br/>(SQLite or in-memory)")]

    MODS --> ASM --> API
    API --> UI
    ASM --> LEDGER
    API --> LEDGER
```

- **Language:** Node.js, standard library + a minimal HTTP layer; vanilla-JS dashboard
  (no React/Vue/jQuery, no CDN).
- **Storage:** SQLite (or in-memory) for the boot-run ledger (§8 of the whitepaper).
- **No external services required** to run the demo locally.

---

## 3. How it maps to the invention

| App element | Invention element (whitepaper §) |
|---|---|
| `src/assembler.js` | Uniform contract + topological fail-fast boot + tiering (§6, §7) |
| Synthetic modules across 4 tiers | Capability tiers; AI runtime as Tier 2 (§6.2) |
| "Tier-0 green before AI loads" indicator | Verified-operable barrier (§7.3) |
| Fault-injection panel | Later-tier fault isolation (§7.5, §11) |
| `/health` rollup view | Aggregated health (§7.6) |
| Boot-run ledger | `BOOT_RUN` / `MODULE_LOAD` / `HEALTH_SAMPLE` data model (§8) |
| Per-domain SQLite namespace per module id | Identity-bound schema isolation (§8, R9) |

---

## 4. Deployment sketch (generic Kubernetes / AKS)

No internal cluster identifiers, namespaces, registries, or hostnames are used. Replace
the placeholders (`<...>`) with your own.

```yaml
# deploy/k8s/deployment.yaml  (illustrative)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: tierboot-demo
spec:
  replicas: 1
  selector:
    matchLabels: { app: tierboot-demo }
  template:
    metadata:
      labels: { app: tierboot-demo }
    spec:
      containers:
        - name: tierboot-demo
          image: <your-registry>/tierboot-demo:<tag>
          ports: [{ containerPort: 8080 }]
          # Tier-0 verified-operable maps to LIVENESS;
          # full-tier readiness maps to READINESS.
          livenessProbe:
            httpGet: { path: /health/live, port: 8080 }   # Tier-0 operable
            initialDelaySeconds: 2
          readinessProbe:
            httpGet: { path: /health/ready, port: 8080 }   # all tiers loaded
            initialDelaySeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: tierboot-demo
spec:
  selector: { app: tierboot-demo }
  ports: [{ port: 80, targetPort: 8080 }]
```

```bash
# Build and deploy (generic; substitute your own registry/cluster)
docker build -t <your-registry>/tierboot-demo:0.1.0 .
docker push  <your-registry>/tierboot-demo:0.1.0
kubectl apply -f deploy/k8s/deployment.yaml
kubectl rollout status deployment/tierboot-demo
```

A Helm chart variant would template `image`, `replicas`, and the enabled-module set so
the same chart can boot a 2-module or 20-module demo. The probe split — **liveness on
Tier-0 operability, readiness on full-tier load** — is the deployment-level expression of
the invention's "operable before ready" guarantee (whitepaper §12).

### Distributed variant (roadmap)

A later version runs **each tier as its own Deployment**: the kernel Deployment's
readiness gates the AI Deployment's rollout, and a health-aggregator sidecar scrapes each
tier's `/health`. This extends the in-process Tier-0-before-AI guarantee to a pod
topology — the kernel pods are Ready and serving before the AI pods are even scheduled.

---

## 5. Roadmap

| Phase | Deliverable |
|---|---|
| P1 | Single-process demo + live tier-health dashboard (Tier-0-green-before-AI). |
| P2 | Fault-injection panel + persistent boot-run ledger. |
| P3 | Helm chart + generic AKS/vanilla-K8s deploy with liveness=Tier-0 / readiness=full. |
| P4 | Distributed variant: tier-per-Deployment, kernel readiness gating the AI Deployment. |

All phases ship under **AGPL-3.0-or-later**, consistent with this defensive publication.
