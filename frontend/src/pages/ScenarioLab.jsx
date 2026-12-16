import { useEffect, useState } from "react";
import { labelMonth } from "./salesCsv";
import "./ScenarioLab.css";

const units = new Intl.NumberFormat("en");
export function capacityGap(row, capacity) {
  return row.units - capacity;
}

export default function ScenarioLab({ rows, onCapacity, maxCapacity, chart }) {
  const [selected, select] = useState(null);
  const [plans, setPlans] = useState([{id:"lean",name:"Lean plan",capacity:115,pinned:true},{id:"buffer",name:"Buffer plan",capacity:135,pinned:true}]);
  const focus = rows.find(row => row.period === selected) ?? rows.at(-1);
  const pinned = plans.filter(plan => plan.pinned);
  useEffect(() => { onCapacity?.(pinned[0]?.capacity ?? null); }, [onCapacity, pinned]);
  const updatePlan = (id, changes) => setPlans(current => current.map(plan => plan.id === id ? {...plan,...changes} : plan));
  return <section className="scenario-lab" aria-labelledby="scenario-title">
    <div className="scenario-top"><div><span className="scenario-kicker">FORECAST LAB / CAPACITY PLANS</span><h2 id="scenario-title">Compare capacity plans</h2><p>Choose one forecast month, then compare two independent capacity plans against the same baseline.</p></div><aside className="scenario-readout" aria-live="polite"><span>Selected month</span><strong>{labelMonth(focus.period,true)}</strong><span>{units.format(focus.units)} projected units</span></aside></div>
    <div className="scenario-months" role="group" aria-label="Select forecast month">{rows.map(row => <button type="button" key={row.period} aria-pressed={focus.period===row.period} onClick={() => select(row.period)}>{labelMonth(row.period)}</button>)}</div>
    <div className="scenario-plan-grid">{plans.map(plan => { const gap=capacityGap(focus,plan.capacity); return <article className="scenario-plan" key={plan.id} data-pinned={plan.pinned} data-gap={gap>0}><div className="scenario-plan-head"><div><h3>{plan.name}</h3><p>{plan.pinned?"Included in comparison":"Unpinned from comparison"}</p></div><button className="scenario-pin" type="button" aria-pressed={plan.pinned} onClick={() => updatePlan(plan.id,{pinned:!plan.pinned})}>{plan.pinned?"Pinned":"Pin plan"}</button></div><label htmlFor={"capacity-"+plan.id}>Monthly capacity <output>{units.format(plan.capacity)} units</output></label><input id={"capacity-"+plan.id} type="range" min="0" max={maxCapacity} value={plan.capacity} onChange={event => updatePlan(plan.id,{capacity:Number(event.target.value)})}/><div className="scenario-plan-result"><strong>{units.format(Math.abs(gap))} <small>units</small></strong><span>{gap>0?"short of capacity":gap<0?"spare capacity":"exactly at capacity"}</span></div></article>;})}</div>
    <div className="scenario-legend"><span>Actual sales</span><span>Baseline forecast</span><span>Selected plan capacity</span></div>{chart}
    <p className="scenario-note">{pinned.length ? pinned.length+" pinned plan"+(pinned.length===1?" is":"s are")+" carried into Strategic Info." : "Pin a plan to carry it into Strategic Info."} The forecast baseline does not change.</p>
  </section>;
}
