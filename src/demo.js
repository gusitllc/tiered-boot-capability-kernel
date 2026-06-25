/**
 * demo.js — executable demonstration + self-check (clean-room)
 * ============================================================
 * Boots the synthetic platform through the assembler and asserts the
 * disclosed invariants. Exits non-zero if any invariant is violated, so
 * the enablement is testable.
 *
 * Run:  node src/demo.js
 * Copyright 2026 Gus IT LLC (Florida, USA). AGPL-3.0-or-later.
 */

'use strict';

const { boot, shutdown, tierOf } = require('./assembler');
const { buildPlatform } = require('./modules');

const lines = [];
const log = (s) => { lines.push(s); console.log(s); };
let failures = 0;
function assert(cond, msg) {
  if (!cond) { failures++; console.error('  ✗ FAIL:', msg); }
  else { console.log('  ✓', msg); }
}

console.log('=== Tiered-Boot Capability Kernel — reference demo ===\n');

// Boot with a deliberately broken AI runtime (Tier 2) and broken domain (Tier 3).
const platform = buildPlatform({ breakAi: true, breakDomain: true });
const kernel = boot(platform, { log });

console.log('\n--- invariant checks ---');

// R4: Tier-0 reached a verified-operable state.
assert(typeof kernel.tier0ReadyMs === 'number', 'R4: Tier-0 verified-operable barrier was recorded');

// R4/R5: the verified-operable barrier was logged BEFORE the AI tier loaded.
const t0Idx = lines.findIndex((l) => l.includes('TIER-0 VERIFIED-OPERABLE'));
const aiIdx = lines.findIndex((l) => l.includes('ai-runtime'));
assert(t0Idx !== -1 && (aiIdx === -1 || t0Idx < aiIdx),
  'R4/R5: Tier-0 became operable before any AI-runtime module was loaded/isolated');

// Kernel (Tier 0) and OS services (Tier 1) are all loaded.
for (const id of ['config', 'bus', 'scheduler', 'health-endpoint', 'database', 'auth', 'access-gate']) {
  assert(kernel.modules.has(id), `Tier 0/1 module loaded and operable: ${id}`);
}

// R6: the broken AI runtime (Tier 2) was ISOLATED, not fatal.
assert(kernel.isolated.has('ai-runtime'), 'R6: broken AI runtime (Tier 2) was isolated, kernel survived');
assert(!kernel.modules.has('ai-runtime'), 'R6: isolated AI module is not counted as loaded');

// R6: the broken domain (Tier 3) was isolated; healthy domains stayed up.
assert(kernel.isolated.has('documents'), 'R6: broken domain (documents) was isolated');
assert(kernel.modules.has('crm') && kernel.modules.has('comms'),
  'R6: healthy domains (crm, comms) loaded despite a sibling domain failing');

// R7: aggregated health rollup is degraded (not down), with the kernel ok.
const h = kernel.health();
assert(h.status === 'degraded', `R7: platform rollup is "degraded" while kernel is up (got "${h.status}")`);
assert(h.modules['config'].status === 'ok', 'R7: kernel module reports ok in the rollup');
assert(h.modules['ai-runtime'].status === 'down', 'R7: isolated AI surfaces as down in the rollup');

console.log('\n--- health rollup ---');
console.log(JSON.stringify(h, null, 2));

// Demonstrate fail-fast (R3): an unmet required dependency refuses boot.
console.log('\n--- fail-fast check (R3) ---');
let refused = false;
try {
  boot([{ id: 'lonely', category: 'D', requires: ['does-not-exist'],
    register() {}, bootstrap() {}, health() { return { status: 'ok' }; } }],
    { log: () => {} });
} catch (err) {
  refused = /Unmet\/invalid dependencies/.test(err.message);
  console.log('  refused boot with:', err.message.split('\n')[0]);
}
assert(refused, 'R3: boot refused (fail-fast) on an unmet required dependency');

// Demonstrate the happy path too (nothing broken).
console.log('\n--- happy-path boot (nothing broken) ---');
const happy = boot(buildPlatform({ breakAi: false, breakDomain: false }), { log: () => {} });
assert(happy.isolated.size === 0, 'happy path: no modules isolated');
assert(happy.health().status === 'ok', 'happy path: platform rollup is ok');

shutdown(kernel);
shutdown(happy);

console.log(`\n=== ${failures === 0 ? 'ALL INVARIANTS HELD' : failures + ' INVARIANT(S) VIOLATED'} ===`);
process.exit(failures === 0 ? 0 : 1);
