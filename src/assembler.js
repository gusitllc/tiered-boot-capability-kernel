/**
 * assembler.js — Tiered-Boot Capability Kernel (clean-room reference)
 * ===================================================================
 * Illustrative, dependency-light implementation of the boot mechanism
 * described in DEFENSIVE-PUBLICATION.md. Node standard library only.
 *
 * This is NOT production code. It contains no secrets, no internal
 * identifiers, and reproduces no proprietary source. Its purpose is to
 * reduce the disclosed COMBINATION to practice:
 *   - one uniform lifecycle contract across all module classes,
 *   - topological, fail-fast dependency boot,
 *   - numbered capability tiers (Tier-0 operable before any AI/domain),
 *   - AI runtime as its own distinct tier (Tier 2),
 *   - later-tier fault isolation that keeps the kernel up,
 *   - worst-case-monotone aggregated health.
 *
 * Copyright 2026 Gus IT LLC (Florida, USA). AGPL-3.0-or-later.
 */

'use strict';

// Category letter -> tier number. Required deps may never point "upward".
const DEFAULT_TIER_MAP = {
  K: 0, // Kernel  (config, registry, bus, scheduler, health)
  S: 1, // Shared OS / policy services (database, auth, audit, access-gate)
  P: 2, // Policy + AI-inference runtime (token router, tool exec, persona)
  D: 3, // Optional business domains (crm, comms, documents)
};

const STATUS_RANK = { ok: 0, unknown: 1, degraded: 2, down: 3 };

/**
 * Topological sort over REQUIRED dependencies only (hard edges).
 * Optional dependencies never create ordering constraints.
 * Detects cycles and names a module involved.
 * @param {Map<string, object>} modules
 * @returns {object[]} dependency-first load order
 */
function topologicalSort(modules) {
  const sorted = [];
  const visited = new Set();
  const visiting = new Set();

  function visit(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      throw new Error(`[assembler] Circular dependency involving "${id}"`);
    }
    visiting.add(id);
    const mod = modules.get(id);
    if (mod) {
      for (const dep of mod.requires || []) {
        if (modules.has(dep)) visit(dep);
      }
    }
    visiting.delete(id);
    visited.add(id);
    if (mod) sorted.push(mod);
  }

  for (const id of modules.keys()) visit(id);
  return sorted;
}

/**
 * Fail-fast: enumerate EVERY unmet required dependency, then refuse boot.
 * Runs before any register/bootstrap side effects.
 * @param {object[]} sortedModules
 * @param {Map<string, object>} moduleMap
 */
function validateRequirements(sortedModules, moduleMap) {
  const errors = [];
  for (const mod of sortedModules) {
    for (const dep of mod.requires || []) {
      if (!moduleMap.has(dep)) {
        errors.push(`"${mod.id}" requires "${dep}" (not registered)`);
      }
    }
    // A required dependency must not point to a higher tier.
    for (const dep of mod.requires || []) {
      const d = moduleMap.get(dep);
      if (d && tierOf(d) > tierOf(mod)) {
        errors.push(`"${mod.id}" (tier ${tierOf(mod)}) requires higher-tier "${dep}" (tier ${tierOf(d)})`);
      }
    }
  }
  if (errors.length) {
    throw new Error(`[assembler] Unmet/invalid dependencies:\n  ${errors.join('\n  ')}`);
  }
}

function tierOf(mod, tierMap = DEFAULT_TIER_MAP) {
  if (typeof mod.tier === 'number') return mod.tier;
  return tierMap[mod.category] ?? 99;
}

/**
 * Worst-case monotone rollup over per-module health.
 * @param {object} kernel
 * @returns {{status:string, modules:object}}
 */
function aggregateHealth(kernel) {
  const result = { status: 'ok', modules: {} };
  for (const [id, mod] of kernel.modules) {
    let h;
    try {
      h = typeof mod.health === 'function' ? mod.health() : { status: 'unknown' };
    } catch (err) {
      h = { status: 'down', error: err.message };
    }
    result.modules[id] = h;
    if (STATUS_RANK[h.status] > STATUS_RANK[result.status]) {
      result.status = h.status;
    }
  }
  // Quarantined (isolated) modules surface as down in the rollup.
  for (const id of kernel.isolated) {
    result.modules[id] = { status: 'down', isolated: true };
    result.status = result.status === 'ok' || result.status === 'unknown'
      ? 'degraded' : result.status === 'degraded' ? 'degraded' : 'down';
  }
  return result;
}

/**
 * Boot the platform in numbered capability tiers.
 * @param {object[]} moduleList — array of modules implementing the contract
 * @param {object} [config]
 * @param {string[]} [config.enabledModules]
 * @param {object}   [config.tierMap]
 * @param {function} [config.log]
 * @returns {object} kernel context
 */
function boot(moduleList, config = {}) {
  const log = config.log || console.log;
  const tierMap = config.tierMap || DEFAULT_TIER_MAP;
  const kernel = {
    config,
    modules: new Map(),       // id -> loaded module
    isolated: new Set(),      // quarantined later-tier modules
    services: {},
    health: () => aggregateHealth(kernel),
    tier0ReadyMs: null,
    _start: Date.now(),
  };

  // Phase 1: assemble enabled module map
  const enabled = config.enabledModules
    ? moduleList.filter((m) => config.enabledModules.includes(m.id))
    : moduleList;
  const moduleMap = new Map(enabled.map((m) => [m.id, m]));

  // Phase 2: topological sort + fail-fast validation (no side effects yet)
  const sorted = topologicalSort(moduleMap);
  validateRequirements(sorted, moduleMap);

  // Phase 3: tier-ordered register + bootstrap, ascending tier.
  const byTier = [...sorted].sort((a, b) => tierOf(a, tierMap) - tierOf(b, tierMap));
  let tier0Done = false;

  for (const mod of byTier) {
    const t = tierOf(mod, tierMap);
    try {
      if (typeof mod.register === 'function') mod.register(kernel);
      if (typeof mod.bootstrap === 'function') mod.bootstrap(kernel);
      kernel.modules.set(mod.id, mod);
      log(`[assembler] tier ${t} loaded: ${mod.id}`);
    } catch (err) {
      if (t <= 1) {
        // Kernel / required OS services: fatal by design.
        throw new Error(`[assembler] FATAL tier-${t} module "${mod.id}": ${err.message}`);
      }
      // Tier 2 (AI) / Tier 3 (domain): ISOLATE, keep the kernel up.
      kernel.isolated.add(mod.id);
      log(`[assembler] tier ${t} ISOLATED: ${mod.id} (${err.message}) — kernel stays up`);
    }

    // Record the verified-operable barrier once Tier 0 is up.
    if (!tier0Done && t === 0) {
      // peek: have we loaded the last tier-0 module?
      const remainingT0 = byTier.filter((m) => tierOf(m, tierMap) === 0 && !kernel.modules.has(m.id));
      if (remainingT0.length === 0) {
        tier0Done = true;
        kernel.tier0ReadyMs = Date.now() - kernel._start;
        log(`[assembler] TIER-0 VERIFIED-OPERABLE at ${kernel.tier0ReadyMs}ms — no AI, no domains loaded`);
      }
    }
  }

  log(`[assembler] boot complete: ${kernel.modules.size} loaded, ${kernel.isolated.size} isolated`);
  return kernel;
}

/**
 * Graceful shutdown in reverse load order; per-module errors tolerated.
 * @param {object} kernel
 */
function shutdown(kernel) {
  const mods = [...kernel.modules.values()].reverse();
  for (const mod of mods) {
    try {
      if (typeof mod.shutdown === 'function') mod.shutdown(kernel);
    } catch (err) {
      (kernel.config.log || console.log)(`[assembler] shutdown error "${mod.id}": ${err.message}`);
    }
  }
}

module.exports = {
  boot,
  shutdown,
  topologicalSort,
  validateRequirements,
  aggregateHealth,
  tierOf,
  DEFAULT_TIER_MAP,
};
