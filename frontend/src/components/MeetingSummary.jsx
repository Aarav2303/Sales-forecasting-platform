
import React, { useState } from "react";

function MeetingSummary() {
  const [meetingTitle, setMeetingTitle] = useState("");
  const [participants, setParticipants] = useState("");
  const [transcript, setTranscript] = useState("");
  const [summaryData, setSummaryData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const leadId = window.location.pathname.split("/").pop();

  const generateSummary = async () => {
    if (!meetingTitle.trim() || !transcript.trim()) {
      setError("Please enter meeting title and transcript.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/conversations/${leadId}/summarize`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            meeting_title: meetingTitle,
            transcript: transcript,
            participants: participants
              .split(",")
              .map((person) => person.trim())
              .filter(Boolean),
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Unable to generate meeting summary.");
      }

      const data = await response.json();
      setSummaryData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: "25px", maxWidth: "900px", margin: "auto" }}>
      <h1>Meeting Summary</h1>

      <h3>Meeting Metadata</h3>

      <input
        placeholder="Meeting Title"
        value={meetingTitle}
        onChange={(e) => setMeetingTitle(e.target.value)}
        style={{ width: "100%", padding: "10px", marginBottom: "12px" }}
      />

      <input
        placeholder="Participants (comma separated)"
        value={participants}
        onChange={(e) => setParticipants(e.target.value)}
        style={{ width: "100%", padding: "10px", marginBottom: "12px" }}
      />

      <h3>Meeting Transcript</h3>

      <textarea
        placeholder="Enter meeting transcript..."
        value={transcript}
        onChange={(e) => setTranscript(e.target.value)}
        rows="8"
        style={{ width: "100%", padding: "10px" }}
      />

      <br /><br />

      <button onClick={generateSummary} disabled={loading}>
        {loading ? "Generating..." : "Generate Summary"}
      </button>

      {error && <p style={{ color: "red" }}>{error}</p>}

      {summaryData && (
        <div style={{ marginTop: "25px" }}>
          <h2>Meeting Summary</h2>
          <p>{summaryData.summary.summary}</p>

          <h3>Key Discussion Points</h3>
          <ul>
            {summaryData.summary.key_discussion_points.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>

          <h3>Action Items</h3>
          <ul>
            {summaryData.summary.action_items.map((item, index) => (
              <li key={index}>
                {item.task} - {item.assignee || "Unassigned"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default MeetingSummary;
