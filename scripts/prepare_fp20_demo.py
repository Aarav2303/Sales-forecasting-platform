from pathlib import Path
import zipfile,io,xml.etree.ElementTree as ET,re,datetime,decimal,json,collections,hashlib
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/".local/fp20-challenge17.zip"
OUTPUT=ROOT/"frontend/public/fp20-demo.local.json"
URL="https://zoomchartswebstorage.blob.core.windows.net/contest/files/CRM%20and%20Sales%20Pipelines.zip"
NS={"m":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
def convert():
 source=SOURCE.read_bytes()
 with zipfile.ZipFile(io.BytesIO(source)) as z:
  with zipfile.ZipFile(io.BytesIO(z.read("CRM and Sales Pipelines_C17_English.xlsx"))) as x:
   shared=[''.join(t.text or '' for t in si.findall('.//m:t',NS)) for si in ET.fromstring(x.read("xl/sharedStrings.xml"))]
   def values(row):
    result={}
    for c in row.findall("m:c",NS):
     v=c.find("m:v",NS)
     if v is not None and v.text is not None:
      result[re.match("[A-Z]+",c.get("r")).group()]=shared[int(v.text)] if c.get("t")=="s" else v.text
    return result
   rows=ET.fromstring(x.read("xl/worksheets/sheet1.xml")).findall(".//m:row",NS)
   header=values(rows[0])
   expected={"A":"Organization","J":"Status","L":"Stage","N":"Deal Value, $","P":"Expected close date","Q":"Actual close date"}
   if any(header.get(k)!=v for k,v in expected.items()): raise ValueError("Unexpected source schema")
   def date(val):
    if not val:return None
    return (datetime.datetime(1899,12,30)+datetime.timedelta(days=float(val))).date().isoformat()
   stages={"Opened":"Prospecting","Initial contact":"Prospecting","Nurturing":"Qualified","Proposal sent":"Proposal"}
   deals=[]; exclusions=collections.Counter(); dates=[]
   for row in rows[1:]:
    d=values(row); status=d.get("J",""); stage=d.get("L","")
    acquired=date(d.get("H")); actual=date(d.get("Q")); expected_date=date(d.get("P"))
    dates.extend(v for v in (acquired,actual) if v)
    if status in ("Customer","Churned Customer") and actual: mapped="Won"
    elif status=="Opportunity" and stage in stages and not actual: mapped=stages[stage]
    else:
     exclusions[status+(" / "+stage if stage else "")]+=1;continue
    amount=decimal.Decimal(d["N"])
    if not (amount.is_finite() and amount>=0 and expected_date and d.get("A")):
     raise ValueError("Invalid source deal value/date/company at row "+row.get("r"))
    deals.append({"id":"fp20-"+row.get("r"),"company":d["A"],"stage":mapped,
                  "amount":str(amount),"expected":expected_date,"actual":actual,
                  "currency":"USD","source_status":status,"source_stage":stage or None})
   if not deals:raise ValueError("No eligible deals")
   payload={"deals":deals,"targets":[],"referenceDate":max(dates),"sourceRows":len(rows)-1,
     "source":URL,"sourceSha256":hashlib.sha256(source).hexdigest(),
     "exclusions":dict(exclusions),"currencyNote":"USD assumed from the source's dollar label.",
     "valueNote":"Source deal value is potential value, including converted customers; not actual invoiced revenue."}
   OUTPUT.parent.mkdir(exist_ok=True,parents=True)
   OUTPUT.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
   print("Source rows",payload["sourceRows"],"included",len(deals),"stages",dict(collections.Counter(d["stage"] for d in deals)),"reference",payload["referenceDate"],"exclusions",dict(exclusions))
if __name__=="__main__":convert()
