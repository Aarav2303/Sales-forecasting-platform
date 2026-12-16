const text=value=>String(value??"").trim();

export function leadPriority(lead){
  const status=text(lead.status).toLowerCase();
  const rules=[
    {label:"Company",max:1,points:text(lead.company_name)?1:0,observed:text(lead.company_name)?"Company recorded":"No company recorded",missing:!text(lead.company_name)},
    {label:"Named contact",max:2,points:text(lead.contact_person)?2:0,observed:text(lead.contact_person)?"Named contact recorded":"No named contact",missing:!text(lead.contact_person)},
    {label:"Reachable email",max:2,points:text(lead.email)?2:0,observed:text(lead.email)?"Email recorded":"No email recorded",missing:!text(lead.email)},
    {label:"Industry context",max:1,points:text(lead.industry)?1:0,observed:text(lead.industry)?"Industry recorded":"No industry recorded",missing:!text(lead.industry)},
    {label:"Engagement",max:3,points:status==="interested"?3:status==="contacted"?2:0,observed:status==="interested"?"Marked interested":status==="contacted"?"Already contacted":status==="new"?"New lead; no engagement points yet":"No recognised engagement status",missing:!["interested","contacted","new"].includes(status)},
  ];
  const points=rules.reduce((sum,rule)=>sum+rule.points,0);
  const maximum=rules.reduce((sum,rule)=>sum+rule.max,0);
  const label=points>=7?"High":points>=4?"Ready":"Build context";
  const action=status==="interested"?"Schedule a discovery call.":status==="contacted"?"Send a tailored follow-up.":text(lead.email)?"Send a concise first-touch email.":"Find a work email before outreach.";
  return {label,points,maximum,rules,action};
}
