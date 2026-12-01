import { validateCampaign } from '../src/discovery/index.mjs';

// Bound retained measurement records before a headless command allocates worlds.
// This is a record-count guard, not a claim about exact JavaScript heap usage.
export const MAX_REPORT_SAMPLES = 32768;

export function validateHeadlessCampaign(input = {}) {
  const config = validateCampaign(input);
  const samples = config.candidates * (1 + Math.ceil(config.steps / config.sampleEvery));
  if (samples > MAX_REPORT_SAMPLES) {
    throw new RangeError(
      'Campaign would retain ' + samples + ' metric samples, above the ' +
      MAX_REPORT_SAMPLES + ' metric-sample budget. Increase sampleEvery or split the campaign.'
    );
  }
  return config;
}
