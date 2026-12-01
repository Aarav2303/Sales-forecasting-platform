import { useEffect, useState } from "react";
import api from "../api/client";

const inputClass = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";

export default function MeetingSummary({ leadId }) {
  const [meetingTitle, setMeetingTitle] = useState("");
  const [participants, setParticipants] = useState("");
  const [transcript, setTranscript] = useState("");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");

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

    setSubmitting(true);
    try {
      const { data } = await api.post(`/conversations/${leadId}/summarize`, {
        meeting_title: meetingTitle.trim(),
        transcript: transcript.trim(),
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
    <section className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">Meeting Summary</h2>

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
          <span>Meeting transcript</span>
          <textarea
            className={inputClass}
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            rows={6}
            required
          />
        </label>

        <button
          type="submit"
          disabled={loading || submitting}
          className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? "Generating…" : "Generate summary"}
        </button>
      </form>

      {loading && <p role="status" className="text-sm">Loading saved summary…</p>}
      {loadError && <p role="alert" className="text-sm text-red-700">{loadError}</p>}
      {submitError && <p role="alert" className="text-sm text-red-700">{submitError}</p>}

      {summary && (
        <div className="space-y-3 break-words text-sm">
          <p>{summary.summary}</p>

          {summary.key_discussion_points.length > 0 && (
            <div>
              <h3 className="font-semibold">Key discussion points</h3>
              <ul className="list-disc pl-5">
                {summary.key_discussion_points.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="font-semibold">Action items</h3>
            {summary.action_items.length === 0 ? (
              <p>No action items recorded.</p>
            ) : (
              <ul className="list-disc pl-5">
                {summary.action_items.map((item, index) => (
                  <li key={index}>
                    {item.task} · {item.assignee || "Unassigned"}
                    {item.due_date && ` · Due ${item.due_date}`}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
