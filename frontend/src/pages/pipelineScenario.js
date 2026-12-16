export const DEFAULT_STAGE_PROBABILITIES = {
  prospecting: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
};

export const isOpenDeal = (deal) => !["won", "lost"].includes(deal.stage.toLowerCase());

export function addDays(date, days) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + Number(days));
  return value.toISOString().slice(0, 10);
}

export function dateIsInRange(date, range) {
  return (!range.start || date >= range.start) && (!range.end || date <= range.end);
}

export function weightedContribution(deal, assumptions) {
  const chance = assumptions[deal.stage.toLowerCase()];
  return chance === "" || chance === undefined ? null : deal.amount * Number(chance) / 100;
}

export function withScenarioDates(deals, scenarioDates) {
  return deals.map((deal) => ({ ...deal, expected: scenarioDates[deal.id] ?? deal.expected }));
}

export function summarizePipeline(deals, assumptions, range) {
  return deals.reduce((summary, deal) => {
    if (!dateIsInRange(deal.expected, range)) return summary;
    const contribution = weightedContribution(deal, assumptions);
    summary.gross += deal.amount;
    if (contribution === null) summary.unknown += deal.amount;
    else summary.weighted += contribution;
    return summary;
  }, { gross: 0, weighted: 0, unknown: 0 });
}

export function scenarioDealChange(deal, revisedExpected, assumptions, range) {
  const contribution = weightedContribution(deal, assumptions);
  const baselineContribution = dateIsInRange(deal.expected, range) && contribution !== null ? contribution : 0;
  const scenarioContribution = dateIsInRange(revisedExpected, range) && contribution !== null ? contribution : 0;
  const sourcePeriod = quarterRange(deal.expected);
  const destinationPeriod = quarterRange(revisedExpected);
  return {
    originalExpected: deal.expected,
    revisedExpected,
    weightedContribution: contribution,
    baselineContribution,
    scenarioContribution,
    delta: scenarioContribution - baselineContribution,
    sourcePeriod,
    destinationPeriod,
    changedQuarter: sourcePeriod.id !== destinationPeriod.id,
  };
}

export function shiftSelectedDates(deals, scenarioDates, selectedIds, days) {
  const selected = new Set(selectedIds);
  return deals.reduce((next, deal) => {
    if (!selected.has(deal.id)) return next;
    const revisedExpected = addDays(scenarioDates[deal.id] ?? deal.expected, days);
    if (revisedExpected === deal.expected) {
      const withoutDeal = { ...next };
      delete withoutDeal[deal.id];
      return withoutDeal;
    }
    return { ...next, [deal.id]: revisedExpected };
  }, { ...scenarioDates });
}

export function quarterRange(date) {
  const [year, month] = date.slice(0, 7).split("-").map(Number);
  const firstMonth = Math.floor((month - 1) / 3) * 3 + 1;
  const pad = (value) => String(value).padStart(2, "0");
  const last = new Date(Date.UTC(year, firstMonth + 2, 0)).getUTCDate();
  return {
    id: `${year}-Q${Math.ceil(month / 3)}`,
    label: `Q${Math.ceil(month / 3)} ${year}`,
    start: `${year}-${pad(firstMonth)}-01`,
    end: `${year}-${pad(firstMonth + 2)}-${pad(last)}`,
  };
}

export function uniqueQuarterRanges(deals) {
  const ranges = new Map();
  deals.forEach((deal) => {
    const range = quarterRange(deal.expected);
    ranges.set(range.id, range);
  });
  return [...ranges.values()].sort((a, b) => a.start.localeCompare(b.start));
}
