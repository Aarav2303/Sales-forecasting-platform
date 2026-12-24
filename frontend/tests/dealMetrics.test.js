import assert from "node:assert/strict";
import test from "node:test";
import {quarterMetrics} from "../src/pages/dealMetrics.js";

test("forecast combines quarter bookings and weighted open deals in one currency",()=>{
  const deal={company:"Example",stage:"Proposal",amount:"50000",currency:"USD",expected:"2027-06-20"};
  const rows=[deal,{...deal,stage:"Won",actual:"2027-04-01",expected:"2027-01-01"},
    {...deal,stage:"Lost",actual:"2027-05-01"},{...deal,currency:"EUR"},{...deal,expected:"2027-07-01"}];
  const summary=quarterMetrics(rows,"2027-Q2","USD");
  assert.equal(summary.forecast,75000);
  assert.equal(summary.open,50000);
  assert.equal(summary.rate,.5);
  assert.equal(summary.months[0].actual,50000);
  assert.equal(summary.months[2].weighted,25000);
  assert.equal(quarterMetrics(rows,"2027-Q2","USD","Proposal").rate,null);
});

test("overdue open weights are separated within selected quarter and currency",()=>{
  const base={company:"Sample",stage:"Proposal",amount:"1000",currency:"USD",expected:"2024-09-20"};
  const rows=[base,{...base,expected:"2024-09-21"},{...base,expected:"2024-02-01"},
    {...base,currency:"EUR"},{...base,stage:"Won",actual:"2024-07-01",source_status:"Churned Customer"}];
  const r=quarterMetrics(rows,"2024-Q3","USD","","2024-09-21");
  assert.equal(r.overdueCount,1);
  assert.equal(r.openCount,2);
  assert.equal(r.overdueGross,1000);
  assert.equal(r.atRisk,500);
  assert.equal(r.converted,1000);
  assert.equal(r.churnedValue,1000);
  assert.equal(r.open,2000);
  assert.equal(r.forecast,1500);
  assert.equal(r.months[2].weighted,500);
  assert.equal(r.months[2].atRisk,500);
});
