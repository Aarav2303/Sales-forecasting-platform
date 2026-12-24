export function suggestLeadOutreach(lead, priority){
  const person=String(lead.contact_person||"").trim().split(/\s+/)[0];
  const greeting=person?`Hi ${person},`:"Hello,";
  const company=String(lead.company_name||"your team").trim();
  const status=String(lead.status||"").trim().toLowerCase();
  const subject=status==="interested"?`A discovery call with ${company}`:status==="contacted"?`Connecting about SalesGenie and ${company}`:`A quick introduction for ${company}`;
  const invitation=status==="interested"?"Would you have 20 minutes this week for a quick call?":status==="contacted"?"Would you be open to a brief conversation about whether SalesGenie fits your workflow?":"Would you be open to a quick introduction?";
  const body=[greeting,"","I'm with the SalesGenie team. We built a workspace to help sales teams prioritize leads, prepare outreach, and plan their pipeline. We would be happy to explore whether it could be useful for your team.","",invitation,"","Best regards,","SalesGenie team"].join("\n");
  return {action:priority.action,subject,body,source:"Local rule-based template using recorded lead fields only"};
}
