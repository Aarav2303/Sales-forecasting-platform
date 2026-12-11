import { useState } from "react";
import api from "../api/client";

export default function HubSpotAddContact({mode, canWrite}) {
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [result,setResult] = useState("");
  const real = mode === "live" && canWrite;
  const local = mode === "sandbox";
  const enabled = real || local;
  async function save(event) {
    event.preventDefault();
    if (!enabled || busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = Object.fromEntries(["firstname","lastname","company","email"].map(key=>[key,String(data.get(key) ?? "").trim()]));
    setBusy(true);
    setError("");
    setResult("");
    try {
      if (real) {
        await api.post("/auth/hubspot/contacts",payload,{withCredentials:true,headers:{"X-Sales-Workspace-Action":"create-hubspot-contact"}});
        setResult("Contact created in the connected HubSpot account. Use Preview contacts to refresh the import list.");
      } else {
        const response = await api.get("/leads/");
        if (!Array.isArray(response.data)) throw new Error("Could not check the local lead directory.");
        if (response.data.some(lead=>lead.email?.trim().toLowerCase()===payload.email.toLowerCase())) {
          setError("That email is already in the local lead directory.");
          return;
        }
        await api.post("/leads/", {company_name:payload.company || payload.email,contact_person:[payload.firstname,payload.lastname].filter(Boolean).join(" ")||null,email:payload.email,status:"new"});
        setResult("Contact saved to local Leads only. Nothing was sent to HubSpot.");
      }
      form.reset();
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail==="string"?detail:"Could not save the contact. Check the email and connection before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="surface space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Create a contact</h2><button className="button-primary" type="button" aria-expanded={open} aria-controls="hubspot-create-contact" disabled={!enabled||busy} onClick={()=>{setOpen(!open);setError("");setResult("");}}> {open?"Close form":"Add Contact"}</button></div>
    <p>{real?"This will create a contact in the connected HubSpot account.":local?"Sandbox: contacts are saved to local Leads only.":"Run Check connection first. A connected account also needs contact creation enabled."}</p>
    {open&&enabled&&<form id="hubspot-create-contact" className="hubspot-contact-form" onSubmit={save}>
      <label>First name <input name="firstname" maxLength={100} autoComplete="given-name"/></label>
      <label>Last name <input name="lastname" maxLength={100} autoComplete="family-name"/></label>
      <label>Company <input name="company" maxLength={255} autoComplete="organization"/></label>
      <label>Email <input name="email" type="email" maxLength={255} autoComplete="email" required/></label>
      <button className="button-primary" disabled={busy} type="submit">{busy?"Saving…":real?"Create in HubSpot":"Save to local Leads"}</button>
    </form>}
    {error&&<p className="field-error" role="alert">{error}</p>}
    {result&&<p role="status">{result}</p>}
  </section>;
}
