# Field stencils

A stencil captures a rectangular arrangement of one or more evolving fields. It can be rotated, reflected, saved and placed elsewhere in a compatible world. This makes coupled chemical seeds, phase defects, resource landscapes and two-population cellular patches reusable authoring material.

Stencils copy explicit field values. They do not clone agents, carry solver rules into the receiving world, or model reproduction. Their source fingerprint, tick, parameters and capture rectangle describe where the arrangement came from. The stored arrays are the authoritative authored arrangement, including after a geometric transform.

## Included specimens

The [collection manifest](../atlas/stencils/index.json) links six JSON stencils and actual field previews:

| Source | Captured arrangement | Fields |
|---|---|---|
| Phase Ocean | Vortex and intrinsic-frequency patch | phase, intrinsic |
| Chemical Weather | Chemical front across coarse-resource blocks | u, v, resource |
| Symbiotic Delta | Two interacting cellular populations | a, b, resource |
| Memory Field | Excitation with its persistent developmental history | u, v, memory |
| Living Labyrinth | Obstacle and nutrient landscape | trail, resource, supply, barrier |
| Ivory Labyrinth | Historical continuous-cellular seed | mass |

The Living Labyrinth preview maps resource, trail and barrier fields. It contains no captured agent population or last-tick agent-activity overlay. Each sample comes from the source's recorded observation state; the original Atlas entries are unchanged.

## API

The browser-safe module is `src/engine/stencils.mjs`:

```js
import {
  captureStencil, transformStencil, stampStencil,
  validateStencil, serializeStencil,
} from './src/engine/stencils.mjs';

const captured = captureStencil(world, {
  x: 16, y: 16, width: 24, height: 20,
  name: 'Chemical seed',
  // Omit channels to capture all writable fields.
  channels: ['u', 'v', 'resource'],
});
const transformed = transformStencil(captured, {
  quarterTurns: 1,  // clockwise; 0, 1, 2 or 3
  flipX: true,     // reflections occur before rotation
  flipY: false,
});
const json = serializeStencil(transformed);
const loaded = validateStencil(json);
const counts = stampStencil(world, loaded, { x: 40, y: 12 });
// counts: touchedCells, changedCells, fieldWrites, clippedCells
```

The example assumes a Chemical Weather world large enough for the selection and placement. The application records stamping through its guarded session layer; direct module callers should likewise place the operation inside their chosen transaction boundary. Invalid input is rejected before any field changes. An unexpected solver-cache failure during the final derived-field refresh is contained by the session's rollback mechanism.

## Format and limits

The standalone format is `schema: "microcosm/field-stencil"`, `schemaVersion: 1`, with an explicit engine version, family, dimensions, channel list and numerical arrays. Its version is independent of experiment schema version 2 used by the optional FFT backend.

A stencil is at most 128 × 128 sites and 4 MiB of normalized UTF-8 JSON. Every captured rectangle must fit inside its source. A stencil must also fit within the receiving world's dimensions, which prevents a wrapped stamp from assigning several source sites to the same destination site. Reflected worlds clip placement at their visible edges; wrapped worlds wrap the placement. A fully clipped stamp changes nothing.

Every value must satisfy the receiving family's declared field bounds. Life cells are binary. Cyclic automata save an explicit state-count encoding, and stamping rejects a different target state count instead of reinterpreting the symbols. Derived channels such as convolution potential, phase coherence, coarse organization and agent activity cannot be captured or imported. Unknown fields and embedded agents are rejected.

Direct and FFT worlds of the same supported family may exchange field stencils. The destination keeps its own numerical implementation and rules. Rotation and reflection transform the spatial arrangement only; they do not rotate anisotropy, direction-dependent solver laws or intrinsic agent headings.

## Exact authoring semantics

Stamping replaces all selected fields simultaneously from validated copies. It does not invoke the scalar brush's chemistry conveniences: copying activation alone leaves the accompanying recovery or substrate field unchanged. Capturing all writable fields preserves the coupled local state explicitly.

Only selected destination sites in the selected evolving fields are assigned. Derived inspection fields are refreshed once if any value changed, so their mathematically dependent neighbourhoods may change. Idempotent stamps skip that refresh and preserve the complete previous observable state. Simulation tick, accumulated model time, RNG position, population and solver parameters are unchanged by the low-level operation.

Chemical Weather retains the stamped fine-grid resource values exactly until the next ordinary tick. That tick mixes resource within the chosen coarse partition, including blocks only partly intersected by the stamp. The conservative mixing rule preserves the corresponding total resource when recharge, uptake and exchange are disabled. Stamping itself is an explicit authored addition or removal of numerical state; it is not resource-funded developmental growth.

The [qualification receipt](../evidence/renaissance-stencils/report.json) records six transformed placements and exact continuation after JSON restoration. Nine automated tests cover every family, both boundaries, sparse/malformed inputs, domain bounds, cyclic encoding, geometry transforms, coarse-resource timing, coupled fields, idempotence, unchanged agents and FFT continuation.
