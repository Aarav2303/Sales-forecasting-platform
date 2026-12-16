import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays,
  scenarioDealChange,
  shiftSelectedDates,
  summarizePipeline,
  withScenarioDates,
} from "../src/pages/pipelineScenario.js";
import { parsePipelineCsv } from "../src/pages/salesCsv.js";

const q2 = { start: "2026-04-01", end: "2026-06-30" };
const q3 = { start: "2026-07-01", end: "2026-09-30" };
const assumptions = { proposal: 40, qualified: 25 };

test("a 30-day scenario shift moves a 40% deal from Q2 to Q3 without changing baseline data", () => {
  const baseline = [
    { id: "D-001", company: "Example Co", stage: "Proposal", amount: 50_000, expected: "2026-06-20" },
    { id: "D-002", company: "Steady Co", stage: "Qualified", amount: 12_000, expected: "2026-06-12" },
  ];
  const scenarioDates = shiftSelectedDates(baseline, {}, ["D-001"], 30);
  const scenario = withScenarioDates(baseline, scenarioDates);

  assert.equal(baseline[0].expected, "2026-06-20");
  assert.equal(scenario[0].expected, "2026-07-20");
  const baselineQ2 = summarizePipeline(baseline, assumptions, q2).weighted;
  const scenarioQ2 = summarizePipeline(scenario, assumptions, q2).weighted;
  const baselineQ3 = summarizePipeline(baseline, assumptions, q3).weighted;
  const scenarioQ3 = summarizePipeline(scenario, assumptions, q3).weighted;
  assert.equal(baselineQ2, 23_000);
  assert.equal(scenarioQ2, 3_000);
  assert.equal(baselineQ2 - scenarioQ2, 20_000);
  assert.equal(baselineQ3, 0);
  assert.equal(scenarioQ3, 20_000);
  assert.equal(scenarioQ3 - baselineQ3, 20_000);
});

test("unscored stages are excluded from weighted totals while still counted as gross pipeline", () => {
  const deals = [{ id: "D-003", company: "Unscored Co", stage: "Discovery", amount: 8_000, expected: "2026-06-20" }];
  assert.deepEqual(summarizePipeline(deals, assumptions, q2), { gross: 8_000, weighted: 0, unknown: 8_000 });
});

test("adding days is calendar-safe across month boundaries", () => {
  assert.equal(addDays("2026-01-31", 30), "2026-03-02");
});

test("repeated scenario shifts stack from the current revised date and can return to baseline", () => {
  const deals = [{ id: "D-004", company: "Stacked Co", stage: "Proposal", amount: 5_000, expected: "2026-06-20" }];
  const first = shiftSelectedDates(deals, {}, ["D-004"], 30);
  const second = shiftSelectedDates(deals, first, ["D-004"], 30);
  const resetByReverseShift = shiftSelectedDates(deals, second, ["D-004"], -60);
  assert.deepEqual(first, { "D-004": "2026-07-20" });
  assert.deepEqual(second, { "D-004": "2026-08-19" });
  assert.deepEqual(resetByReverseShift, {});
});

test("scenario detail distinguishes a quarter move from a within-window date move", () => {
  const deal = { id: "D-005", company: "Timing Co", stage: "Proposal", amount: 50_000, expected: "2026-06-20" };
  const customWindow = { start: "2026-06-15", end: "2026-06-25" };
  const quarterMove = scenarioDealChange(deal, "2026-07-20", assumptions, q2);
  const customWindowMove = scenarioDealChange(deal, "2026-07-20", assumptions, customWindow);
  const withinWindow = scenarioDealChange({ ...deal, expected: "2026-06-10" }, "2026-06-15", assumptions, q2);
  assert.equal(quarterMove.weightedContribution, 20_000);
  assert.equal(quarterMove.sourcePeriod.label, "Q2 2026");
  assert.equal(quarterMove.destinationPeriod.label, "Q3 2026");
  assert.equal(quarterMove.changedQuarter, true);
  assert.equal(quarterMove.baselineContribution, 20_000);
  assert.equal(quarterMove.scenarioContribution, 0);
  assert.equal(customWindowMove.baselineContribution, 20_000);
  assert.equal(customWindowMove.scenarioContribution, 0);
  assert.equal(customWindowMove.delta, -20_000);
  assert.equal(withinWindow.changedQuarter, false);
  assert.equal(withinWindow.baselineContribution, 20_000);
  assert.equal(withinWindow.scenarioContribution, 20_000);
  assert.equal(withinWindow.delta, 0);
});

test("an unscored timing move reports zero window contribution without inventing a weighted amount", () => {
  const deal = { id: "D-006", company: "Unscored Co", stage: "Discovery", amount: 8_000, expected: "2026-06-20" };
  const change = scenarioDealChange(deal, "2026-07-20", assumptions, q2);
  assert.equal(change.weightedContribution, null);
  assert.equal(change.baselineContribution, 0);
  assert.equal(change.scenarioContribution, 0);
  assert.equal(change.delta, 0);
});

test("empty selections leave scenario dates untouched", () => {
  const deals = [{ id: "D-007", company: "No change Co", stage: "Proposal", amount: 5_000, expected: "2026-06-20" }];
  assert.deepEqual(shiftSelectedDates(deals, {}, [], 30), {});
});

test("the deal CSV keeps existing missing-date and mixed-currency validation", () => {
  assert.throws(() => parsePipelineCsv("deal_id,company,stage,amount,currency\nD-005,Missing Date,Proposal,50000,USD\n"), /expected_close_date/);
  assert.throws(() => parsePipelineCsv("deal_id,company,stage,amount,expected_close_date,currency\nD-006,USD Deal,Proposal,50000,2026-06-20,USD\nD-007,EUR Deal,Proposal,50000,2026-06-20,EUR\n"), /mixed currencies/);
});
