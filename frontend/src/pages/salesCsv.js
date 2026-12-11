function readRows(text) {
  const rows = [];
  let row = [], field = "", quoted = false, closed = false;
  const endField = () => { row.push(field.trim()); field = ""; closed = false; };
  const endRow = () => { endField(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i+1] === '"') { field += '"'; i += 1; }
      else if (c === '"') { quoted = false; closed = true; }
      else field += c;
    } else if (c === ",") endField();
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i+1] === "\n") i += 1; endRow(); }
    else if (closed && !/\s/.test(c)) throw new Error("Unexpected text after a quoted field.");
    else if (c === '"' && !closed && !field.trim()) { quoted = true; field = ""; }
    else if (c === '"') throw new Error("Unexpected quote in an unquoted field.");
    else if (!closed) field += c;
  }
  if (quoted) throw new Error("An opening quote has no matching closing quote.");
  endRow();
  return rows;
}

export function parseSalesCsv(text) {
  const [rawHeader, ...rows] = readRows(text.replace(/^\uFEFF/, ""));
  if (!rawHeader || !rows.length) throw new Error("The CSV needs a header and data rows.");
  const header = rawHeader.map(v => v.toLowerCase().replace(/\s+/g,"_"));
  const find = names => header.findIndex(h=>names.includes(h));
  const dateCol = find(["sale_date","date","month"]);
  const unitsCol = find(["units_sold","units","sales_units","quantity"]);
  if (dateCol < 0 || unitsCol < 0) throw new Error("Include sale_date and units_sold columns.");
  if (rows.length > 20000) throw new Error("Use a CSV with no more than 20,000 rows.");
  const totals = new Map();
  rows.forEach((row,i)=>{
    if(row.length !== header.length) throw new Error("Data row "+(i+1)+": wrong number of columns.");
    const date = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(row[dateCol] ?? "");
    const rawUnits = row[unitsCol] ?? "";
    const units = Number(rawUnits);
    if (!date) throw new Error("Data row "+(i+1)+": use YYYY-MM-DD or YYYY-MM dates.");
    const year=Number(date[1]), month=Number(date[2]), day=Number(date[3] ?? 1);
    if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year,month,0)).getUTCDate()) throw new Error("Data row "+(i+1)+": invalid date.");
    if (!/^\d+$/.test(rawUnits) || !Number.isSafeInteger(units) || units > 1e9) throw new Error("Data row "+(i+1)+": units must be a nonnegative whole number up to one billion.");
    const period=year*12+month-1;
    totals.set(period,(totals.get(period)??0)+units);
  });
  const history = [...totals].sort((a,b)=>a[0]-b[0]).map(([period,units])=>({period,units}));
  if(history.length < 3) throw new Error("Include at least three consecutive months of sales.");
  if(history.some((entry,i)=>i>0 && entry.period !== history[i-1].period+1)) throw new Error("The CSV has missing months. Include each month, using 0 units when there were no sales.");
  return {history,rowCount:rows.length};
}

export function labelMonth(period, includeYear=false) {
  return new Intl.DateTimeFormat("en", {month:"short", ...(includeYear?{year:"numeric"}:{}),timeZone:"UTC"})
    .format(new Date(Date.UTC(Math.floor(period/12),period%12,1)));
}
