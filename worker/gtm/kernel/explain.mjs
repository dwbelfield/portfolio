// The explanation shape every score or decision a module returns carries (docs/gtm-engine.md, "Explanations"), so a
// person or an agent can see why: {score, band, version, inputs: [{name, value, contribution, source, asOf}], method,
// computedAt}. explanation() checks and freezes one; it computes nothing.
import * as v from './validate.mjs';

export function explanation({score, band = null, version, inputs = [], method, computedAt = null} = {}) {
  v.number(score, 'score');
  v.string(band, 'band', {nullable: true, max: 40});
  v.string(String(version ?? ''), 'version', {max: 60});
  v.string(method, 'method', {max: 200});
  v.array(inputs, 'inputs', {max: 200});
  const clean = inputs.map((input, i) => {
    v.object(input, 'inputs[' + i + ']');
    return Object.freeze({
      name: v.string(input.name, 'inputs[' + i + '].name', {max: 120}),
      value: input.value === undefined ? null : input.value,
      contribution: v.number(input.contribution ?? 0, 'inputs[' + i + '].contribution'),
      source: v.string(input.source, 'inputs[' + i + '].source', {nullable: true, optional: true, max: 120}) ?? null,
      asOf: v.timestamp(input.asOf, 'inputs[' + i + '].asOf', {optional: true}) ?? null,
    });
  });
  return Object.freeze({score, band, version: String(version), inputs: Object.freeze(clean), method,
    computedAt: v.timestamp(computedAt, 'computedAt', {optional: true}) ?? null});
}
