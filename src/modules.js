/**
 * modules.js — synthetic 12-module, 4-tier platform (clean-room)
 * ==============================================================
 * A fictional module graph used only to demonstrate the boot mechanism.
 * Includes a deliberately broken Tier-2 "AI" module and a deliberately
 * broken Tier-3 domain to exercise later-tier fault isolation.
 *
 * No real platform, secret, or proprietary logic is represented here.
 * Copyright 2026 Gus IT LLC (Florida, USA). AGPL-3.0-or-later.
 */

'use strict';

// A tiny helper to fabricate a module with a stable health() result.
function mod(spec, status = 'ok') {
  return {
    register() {},
    bootstrap() {},
    shutdown() {},
    health() { return { status, id: spec.id }; },
    ...spec,
  };
}

/**
 * Build the synthetic platform.
 * @param {object} [opts]
 * @param {boolean} [opts.breakAi=true]      — make the AI runtime throw at bootstrap
 * @param {boolean} [opts.breakDomain=true]  — make one domain throw at bootstrap
 * @returns {object[]}
 */
function buildPlatform(opts = {}) {
  const breakAi = opts.breakAi !== false;
  const breakDomain = opts.breakDomain !== false;

  // ── Tier 0 — Kernel (category K) ──────────────────────────────
  const config = mod({ id: 'config', category: 'K', requires: [] });
  const bus = mod({ id: 'bus', category: 'K', requires: ['config'] });
  const scheduler = mod({ id: 'scheduler', category: 'K', requires: ['bus'] });
  const healthEp = mod({ id: 'health-endpoint', category: 'K', requires: ['bus'] });

  // ── Tier 1 — Shared OS / policy services (category S) ─────────
  const database = mod({ id: 'database', category: 'S', requires: ['config'] });
  const auth = mod({ id: 'auth', category: 'S', requires: ['database'] });
  const accessGate = mod({ id: 'access-gate', category: 'S', requires: ['auth'] });

  // ── Tier 2 — AI-inference runtime (category P) ────────────────
  const aiRuntime = mod({
    id: 'ai-runtime',
    category: 'P',
    requires: ['access-gate'],         // depends DOWN-tier only
    optional: ['scheduler'],
    bootstrap() {
      if (breakAi) {
        // Simulate a provider-credential validation failure at startup.
        throw new Error('AI provider credential validation failed');
      }
    },
  }, breakAi ? 'down' : 'ok');

  // ── Tier 3 — Optional business domains (category D) ───────────
  // Domains declare the AI runtime OPTIONAL, not required, so they boot
  // even when the AI tier is isolated. Each owns a schema named for its id.
  const crm = mod({ id: 'crm', category: 'D', requires: ['database'], optional: ['ai-runtime'], schema: 'crm' });
  const comms = mod({ id: 'comms', category: 'D', requires: ['database'], optional: ['ai-runtime'], schema: 'comms' });
  const documents = mod({
    id: 'documents',
    category: 'D',
    requires: ['database'],
    optional: ['ai-runtime'],
    schema: 'documents',
    bootstrap() {
      if (breakDomain) {
        throw new Error('documents domain failed to initialize its schema');
      }
    },
  }, breakDomain ? 'down' : 'ok');

  return [
    config, bus, scheduler, healthEp,    // Tier 0
    database, auth, accessGate,          // Tier 1
    aiRuntime,                           // Tier 2
    crm, comms, documents,               // Tier 3
  ];
}

module.exports = { buildPlatform };
