import { useEffect, useRef, useState } from "react";
import api from "../api/client";
import {PRACTICE_MEETING,summarizePractice} from "./meetingPractice";

const inputClass = "w-full rounded-md border border-theme-line px-3 py-2 text-sm";

export default function MeetingSummary({ leadId, contactName }) {
  const [meetingTitle, setMeetingTitle] = useState("");
  const [participants, setParticipants] = useState("");
  const [repName,setRepName]=useState("");
  const isTaylor=String(contactName||"").trim().split(/\s+/)[0].toLowerCase()==="taylor";
  const [transcript, setTranscript] = useState("");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [practice,setPractice]=useState(false);
  const [practiceSummary,setPracticeSummary]=useState(null);
  function usePractice(localOnly=true) {
    setPractice(localOnly);setPracticeSummary(null);setSubmitError("");
    setMeetingTitle(PRACTICE_MEETING.title);setParticipants(PRACTICE_MEETING.participants);setRepName(PRACTICE_MEETING.repName);setTranscript(PRACTICE_MEETING.transcript);
  }
  function exitPractice() {
    setPractice(false);setPracticeSummary(null);setMeetingTitle("");setParticipants("");setRepName("");setTranscript("");setSubmitError("");
  }
  const shownSummary=practice?practiceSummary:summary;
  const resultRef=useRef(null);
  useEffect(()=>{
    if(!shownSummary)return;
    const frame=requestAnimationFrame(()=>{
      const el=resultRef.current;
      if(!el)return;
      const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({block:"start",behavior:reduce?"instant":"smooth"});
      el.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[shownSummary]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSummary() {
      try {
        const { data } = await api.get(`/conversations/${leadId}`, {
          signal: controller.signal,
        });
        setSummary(data?.summary ?? null);
      } catch {
        if (!controller.signal.aborted) {
          setLoadError("Could not load the saved meeting summary.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadSummary();
    return () => controller.abort();
  }, [leadId]);

  async function generateSummary(event) {
    event.preventDefault();
    setSubmitError("");

    if (!meetingTitle.trim() || !transcript.trim()) {
      setSubmitError("Enter a meeting title and transcript.");
      return;
    }

    if(practice) {setPracticeSummary(summarizePractice(transcript));return;}
    setSubmitting(true);
    try {
      const { data } = await api.post(`/conversations/${leadId}/summarize`, {
        meeting_title: meetingTitle.trim(),
        transcript: transcript.trim(),
        rep_name:repName.trim()||null,
        participants: participants
          .split(",")
          .map((person) => person.trim())
          .filter(Boolean),
      });
      setSummary(data.summary);
      setLoadError("");
    } catch (error) {
      const detail = error.response?.data?.detail;
      setSubmitError(
        typeof detail === "string" ? detail : "Could not generate a meeting summary."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="meeting-summary min-w-0 space-y-4 rounded-xl border border-theme-line bg-surface p-5 shadow-sm">
      <h2 className="text-base font-semibold text-ink">Meeting Summary</h2>
      <div className="flex flex-wrap gap-2"><button type="button" className="button-secondary" onClick={()=>usePractice(true)}>Use practice transcript</button><button type="button" className="button-secondary" disabled={submitting||!isTaylor} title={isTaylor?"Use the fictional Taylor/Jordan example":"Select Taylor Demo before saving this fictional meeting"} onClick={()=>usePractice(false)}>Load fictional transcript for Gemini</button>{practice&&<button type="button" className="button-secondary" onClick={exitPractice}>Exit practice</button>}</div>
      {practice?<p role="status" className="text-xs text-muted">Practice mode: prewritten fictional example or explicit-action extraction for edited text. Not saved; no Gemini or CRM request.</p>:<p className="text-xs text-muted">Generating a summary sends the entered meeting details to Gemini when configured and saves the result to this lead. A local extractive fallback is labeled if Gemini is unavailable.</p>}

      {shownSummary && <SummaryResult summary={shownSummary} practice={practice} resultRef={resultRef}/>}
      <form onSubmit={generateSummary} className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span>Meeting title</span>
          <input
            className={inputClass}
            value={meetingTitle}
            onChange={(event) => setMeetingTitle(event.target.value)}
            maxLength={255}
            required
          />
        </label>

        <label className="block space-y-1 text-sm">
          <span>Participants (comma separated)</span>
          <input
            className={inputClass}
            value={participants}
            onChange={(event) => setParticipants(event.target.value)}
          />
        </label>

        <label className="block space-y-1 text-sm">
          <span>Our rep (optional)</span>
          <input className={inputClass} value={repName} maxLength={120} onChange={e=>setRepName(e.target.value)}/>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Meeting transcript</span>
          <textarea
            className={inputClass}
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            rows={8}
            required
          />
        </label>

        <button
          type="submit"
          disabled={(!practice&&loading) || submitting}
          className="button-primary"
        >
          {submitting ? "Generating…" : practice?"Generate summary (practice)":"Generate summary"}
        </button>
      </form>

      {loading && <p role="status" className="text-sm">Loading saved summary…</p>}
      {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
      {submitError && <p role="alert" className="text-sm text-danger">{submitError}</p>}

    </section>
  );
}

function capitalize(value){return value?value.charAt(0).toUpperCase()+value.slice(1):value;}

function SummaryResult({summary,practice,resultRef}){
  const structured=Boolean(summary.outcome);
  const items=summary.action_items||[];
  const source=practice?"Practice example · not saved":summary.source==="gemini"?"Gemini-generated summary":summary.source==="local_fallback"?"Local extractive fallback":"Saved summary";
  return <section ref={resultRef} tabIndex={-1} className="space-y-4 border border-theme-line rounded-xl p-4 break-words text-sm scroll-mt-24" aria-label="Meeting outcome and actions">
    <p className="count-label" role="status">{source}</p>
    <div><h3 className="font-semibold text-ink">{structured?"Outcome":"Summary"}</h3><p className="mt-1 text-base">{summary.outcome||summary.summary}</p></div>
    <div><h3 className="font-semibold text-ink">Action items</h3>
      {items.length?<ul className="mt-2 space-y-2">{items.map((item,index)=><li key={index} className="rounded-lg border border-theme-line bg-canvas/70 p-3"><p className="font-medium">{capitalize(item.task)}</p><p className="text-xs text-muted mt-1">Owner: {item.assignee||"Not discussed"} · Due: {item.due_date||"Not discussed"}</p></li>)}</ul>:<p className="mt-1">No explicit action items recorded.</p>}
    </div>
    {structured?<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{[["Customer needs",summary.customer_needs],["Concerns and open questions",summary.concerns],["Timeline and budget",summary.timeline_budget],["Next step",summary.next_step]].map(([label,value])=><div key={label} className="rounded-lg border border-theme-line p-3"><h3 className="font-semibold text-ink">{label}</h3><p className="mt-1">{(label==="Next step"?capitalize(value):value)||"Not discussed"}</p></div>)}</div>:Boolean(summary.key_discussion_points?.length)&&<div><h3 className="font-semibold">Key discussion points</h3><ul className="list-disc pl-5">{summary.key_discussion_points.map((point,index)=><li key={index}>{point}</li>)}</ul></div>}
  </section>;
}
