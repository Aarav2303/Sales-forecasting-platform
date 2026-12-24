import {DEFAULT_STAGE_PROBABILITIES, isOpenDeal, quarterRange, weightedContribution} from "./pipelineScenario.js";

export const stages = ["Prospecting", "Qualified", "Proposal", "Negotiation", "Won", "Lost"];
export const currencies = ["USD", "EUR", "GBP", "INR", "CAD", "AUD"];
export const today = () => new Date().toISOString().slice(0, 10);
export const money = (value, currency) => new Intl.NumberFormat(undefined, {style:"currency", currency}).format(value);

export function overdueDays(deal, referenceDate) {
  if (!referenceDate || !isOpenDeal(deal) || !deal.expected || deal.expected >= referenceDate) return 0;
  return Math.round((Date.parse(referenceDate+"T00:00:00Z")-Date.parse(deal.expected+"T00:00:00Z"))/86400000);
}

export function quarterMetrics(deals, quarter, currency, stage = "", referenceDate = null) {
  const months = Array.from({length:3}, () => ({actual:0, weighted:0, atRisk:0}));
  const accounts = new Map();
  const pipeline = new Map();
  let won = 0, closed = 0, open = 0, openCount = 0, overdueCount = 0, overdueGross = 0, churnedValue = 0, churnedCount = 0;
  for (const deal of deals) {
    if (deal.currency !== currency || (stage && stage !== deal.stage)) continue;
    const active = isOpenDeal(deal);
    const date = active ? deal.expected : deal.actual;
    if (!date || quarterRange(date).id !== quarter) continue;
    const month = months[(Number(date.slice(5,7))-1)%3];
    const amount = Number(deal.amount);
    if (active) {
      const weighted=weightedContribution(deal, DEFAULT_STAGE_PROBABILITIES) ?? 0;
      if (overdueDays(deal,referenceDate)>0) { month.atRisk += weighted; overdueCount++; overdueGross += amount; }
      else month.weighted += weighted;
      open += amount; openCount++;
      accounts.set(deal.company, (accounts.get(deal.company) ?? 0) + amount);
      pipeline.set(deal.stage, (pipeline.get(deal.stage) ?? 0) + amount);
    } else {
      closed++;
      if (deal.stage === "Won") {
        month.actual += amount; won++;
        if (deal.source_status==="Churned Customer") {churnedCount++;churnedValue+=amount;}
      }
    }
  }
  return {months, open, openCount, pipeline, accounts, rate:closed ? won/closed : null, overdueCount, overdueGross,
    converted:months.reduce((sum,m)=>sum+m.actual,0), wonCount:won, churnedCount,churnedValue,
    atRisk:months.reduce((sum,m)=>sum+m.atRisk,0),
    forecast:months.reduce((sum, m) => sum + m.actual + m.weighted, 0)};
}
