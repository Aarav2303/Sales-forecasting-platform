export function suggestLeadOutreach(lead, priority){
  const person=String(lead.contact_person||"").trim();
  const greeting=person?`Hi ${person},`:`Hello,`;
  const company=String(lead.company_name||"your team").trim();
  const industry=String(lead.industry||"").trim();
  const context=industry?` I noticed ${company} is listed in ${industry}.`:"";
  const subject=priority.label==="High"?`Next steps for ${company}`:`A quick introduction for ${company}`;
  const body=[greeting,"",`I’m reaching out to introduce SalesGenie and learn whether a short conversation would be useful for ${company}.${context}`,"",priority.action,"","Best regards,"].join("\n");
  return {action:priority.action,subject,body,source:"Local rule-based template using recorded lead fields only"};
}
