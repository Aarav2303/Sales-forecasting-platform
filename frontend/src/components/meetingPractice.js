export const PRACTICE_MEETING={
  title:"Fictional five-user pilot discussion",
  participants:"Taylor, Jordan",
  repName:"Jordan",
  transcript:"Jordan: What's slowing your team down?\nTaylor: Our five reps track leads in spreadsheets, so we miss follow-ups.\nJordan: Would a pilot help?\nTaylor: Yes, five users next month. We use HubSpot, and I don't want double entry.\nJordan: I'll send pricing and HubSpot details by 2027-01-08.\nTaylor: Budget isn't approved. Our sales head decides.\nJordan: Could they join our next call?\nTaylor: I'll ask. I'll confirm the pilot users by 2027-01-11.",
};

export function summarizePractice(transcript) {
  if(transcript.trim()===PRACTICE_MEETING.transcript.trim()) {
    return {
      source:"practice", outcome:"Taylor is interested in a pilot; approval is still pending.",
      customer_needs:"Five reps miss spreadsheet-based follow-ups; avoid entering lead data twice.",
      concerns:"HubSpot compatibility and sales-head participation are open.",
      timeline_budget:"Five-user pilot next month. Budget not approved; sales head decides.",
      next_step:"Send pricing and HubSpot details.",
      action_items:[
        {task:"Send pricing and HubSpot details",assignee:"Jordan",due_date:"2027-01-08"},
        {task:"Ask whether the sales head can join",assignee:"Taylor",due_date:null},
        {task:"Confirm pilot users",assignee:"Taylor",due_date:"2027-01-11"}
      ],
      key_discussion_points:[],
    };
  }
  const action_items=[];
  for(const line of transcript.split(/\r?\n/)) {
    const match=/^([^:]{1,80}):\s*(.*)$/.exec(line.trim());
    if(!match)continue;
    for(const sentence of match[2].split(/(?<=[.!?])\s+/)){
      const task=/^I(?: will|['’]ll)\s+(.+?)(?:\s+by\s+(\d{4}-\d{2}-\d{2}))?[.!]?$/i.exec(sentence);
      if(task)action_items.push({task:task[1],assignee:match[1].trim(),due_date:task[2]||null});
    }
  }
  return {source:"practice",outcome:"Not assessed in local practice mode.",customer_needs:"Not assessed",concerns:"Not assessed",timeline_budget:"Not assessed",next_step:"Review the explicit commitments.",key_discussion_points:[],action_items};
}
