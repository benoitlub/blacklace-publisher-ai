import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { publisherCronPlan } from "../scheduled-cadence";
test("one cron preserves 96 tentacle ticks and 24 hourly observations per UTC day", () => {
  const start = Date.parse("2027-01-02T00:00:00Z");
  let cycles = 0, learning = 0;
  for (let quarter = 0; quarter < 96; quarter++) {
    const plan = publisherCronPlan("*/15 * * * *", start + quarter * 15 * 60_000);
    cycles += Number(plan.runTentacle);
    learning += Number(plan.observeLearning);
  }
  assert.equal(cycles, 96);
  assert.equal(learning, 24);
  const toml = readFileSync(new URL("../../wrangler.toml", import.meta.url), "utf8");
  assert.match(toml, /crons = \["\*\/15 \* \* \* \*"\]/);
  assert.doesNotMatch(toml, /"37 \* \* \* \*"/);
});
test("delayed execution follows scheduled UTC time; a legacy tick never runs production", () => {
  assert.deepEqual(publisherCronPlan("*/15 * * * *", Date.parse("2027-01-02T05:45:00Z")), {runTentacle:true,observeLearning:true});
  assert.deepEqual(publisherCronPlan("*/15 * * * *", Date.parse("2027-01-02T06:00:00Z")), {runTentacle:true,observeLearning:false});
  assert.deepEqual(publisherCronPlan("37 * * * *"), {runTentacle:false,observeLearning:true});
  assert.deepEqual(publisherCronPlan("unexpected"), {runTentacle:false,observeLearning:false});
  assert.deepEqual(publisherCronPlan("*/15 * * * *"), {runTentacle:true,observeLearning:false});
});
