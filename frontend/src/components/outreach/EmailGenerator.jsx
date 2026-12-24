import React, { useRef, useState, useEffect, useCallback } from "react";
import { useParams, useLocation } from "react-router-dom";

import { API_BASE } from "../../api/baseUrl";
import { sessionHeaders } from "../../api/csrf";
import { leadPriority } from "../../pages/leadPriority";
import { suggestLeadOutreach } from "../../pages/leadOutreachSuggestion";

function getWordCount(text) {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function EmailGenerator() {
  const { leadId } = useParams();
  const location = useLocation();
  const stateLead = location.state?.lead;
  const [resolvedLead,setResolvedLead]=useState(null);
  const selectedLead=resolvedLead&&String(resolvedLead.id)===String(leadId)?resolvedLead:stateLead;
  const suggestedDraft = location.state?.suggestedDraft;

  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [charCount, setCharCount] = useState(0);
  const [wordCount, setWordCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saveState, setSaveState] = useState("idle"); // "idle" | "saving" | "saved" | "error"
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingSuggestion,setPendingSuggestion] = useState(null);
  const [aiBusy,setAiBusy] = useState(false);
  const aiResultRef=useRef(null);
  const shouldRevealAiRef=useRef(false);
  useEffect(()=>{
    if(!pendingSuggestion||!shouldRevealAiRef.current)return;
    shouldRevealAiRef.current=false;
    const frame=requestAnimationFrame(()=>{
      const el=aiResultRef.current;
      if(!el)return;
      const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({block:'start',behavior:reduce?'instant':'smooth'});
      el.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[pendingSuggestion]);
  const [linkOpen,setLinkOpen]=useState(false);
  const [linkUrl,setLinkUrl]=useState("");
  const [linkError,setLinkError]=useState("");
  const linkRangeRef=useRef(null);

  const editorRef = useRef(null);
  const isHydratingRef = useRef(false);
  const hasUserEditedRef = useRef(false);
  const autoSaveTimerRef = useRef(null);

  const defaultMessage = "Hello,\n\nI am reaching out to learn whether a brief conversation would be useful.\n\nBest regards,";

  const syncCounts = useCallback(() => {
    const text = editorRef.current?.innerText || "";
    setCharCount(text.length);
    setWordCount(getWordCount(text));
  }, []);

  const applySuggestedDraft = useCallback((draft) => {
    if (!draft || !editorRef.current) return;
    isHydratingRef.current = true;
    setSubject(draft.subject || "");
    editorRef.current.innerText = draft.body || "";
    syncCounts();
    setPendingSuggestion(null);
    setSaveState("idle");
    setStatusMessage(draft.source==="gemini_opt_in"?"Gemini draft applied. Review and edit before saving; nothing has been sent.":"Local template applied. Review and edit before saving; nothing has been sent.");
    isHydratingRef.current = false;
  }, [syncCounts]);

  const getSessionHeaders = () => sessionHeaders({ "Content-Type": "application/json" });

  const persistOutreach = useCallback(
    async (nextSubject, nextBodyText, { manual = false } = {}) => {
      if (!leadId) {
        if (manual) {
          window.alert("Select a lead first to save edits to the database.");
        }
        return;
      }

      setSaveState("saving");
      if (manual) {
        setStatusMessage("");
      }

      try {
        const res = await fetch(`${API_BASE}/outreach/${leadId}`, {
          method: "PUT",
          headers: getSessionHeaders(),
          credentials: "include",
          body: JSON.stringify({
            subject: nextSubject,
            email_body: nextBodyText,
          }),
        });

        if (!res.ok) {
          throw new Error("Failed to save outreach");
        }

        setSaveState("saved");
        setStatusMessage(
          manual ? "Edits saved successfully!" : "Auto-saved to workspace."
        );
      } catch {
        setSaveState("error");
        setStatusMessage("Could not save changes. Check backend connection.");
      }
    },
    [leadId]
  );

  const scheduleAutoSave = useCallback(
    (nextSubject = subject) => {
      if (!leadId || isHydratingRef.current || !hasUserEditedRef.current) {
        return;
      }

      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }

      autoSaveTimerRef.current = setTimeout(() => {
        const bodyText = editorRef.current?.innerText || "";
        persistOutreach(nextSubject, bodyText, { manual: false });
      }, 1200);
    },
    [leadId, subject, persistOutreach]
  );

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  // Pre-fill recipient email & fetch existing outreach plan via GET /outreach/{leadId}
  useEffect(() => {
    hasUserEditedRef.current = false;
    setSaveState("idle");
    setPendingSuggestion(suggestedDraft || null);

    let active=true;
    const controller=new AbortController();
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    setResolvedLead(null);setTo("");setSubject("");setStatusMessage("");
    if(editorRef.current)editorRef.current.innerText=defaultMessage;
    if (!leadId) {syncCounts();setLoading(false);isHydratingRef.current=false;return ()=>controller.abort();}
    setLoading(true);isHydratingRef.current=true;
    async function fetchExistingOutreach() {
      try {
        const leadResponse=await fetch(`${API_BASE}/leads/${leadId}`,{headers:getSessionHeaders(),credentials:"include",signal:controller.signal});
        if(!leadResponse.ok)throw new Error("Lead not available");
        const lead=await leadResponse.json();
        if(!active)return;
        setResolvedLead({...lead,name:lead.company_name||lead.contact_person});
        setTo(lead.email||"");
        const draft=suggestedDraft||suggestLeadOutreach(lead,leadPriority(lead));
        setSubject(draft.subject||"");
        if(editorRef.current)editorRef.current.innerText=draft.body||defaultMessage;
        const res=await fetch(`${API_BASE}/outreach/${leadId}`,{headers:getSessionHeaders(),credentials:"include",signal:controller.signal});
        if(!active)return;
        if(res.ok) {
          const data=await res.json();
          if(!active)return;
          if(data?.plan) {
            setSubject(data.plan.subject||"");
            if(editorRef.current)editorRef.current.innerText=data.plan.email_body||"";
            setStatusMessage("Loaded saved outreach plan.");
          }else setStatusMessage("Personalized local template — review before saving. Nothing sent.");
        }else setStatusMessage("Personalized local template — review before saving. Nothing sent.");
      }catch {
        if(active)setStatusMessage("Could not load the selected lead or its saved draft.");
      }finally{
        if(active){syncCounts();isHydratingRef.current=false;setLoading(false);}
      }
    }
    fetchExistingOutreach();
    return ()=>{active=false;controller.abort();};
  }, [leadId, stateLead, suggestedDraft, syncCounts]);

  const handleSubjectChange = (e) => {
    const nextSubject = e.target.value;
    setSubject(nextSubject);
    hasUserEditedRef.current = true;
    scheduleAutoSave(nextSubject);
  };

  const handleEditorInput = () => {
    syncCounts();
    if (!isHydratingRef.current) {
      hasUserEditedRef.current = true;
      scheduleAutoSave(subject);
    }
  };

  // Text formatting
  const formatText = (command) => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();

    if(command==="createLink") {
      const selection=window.getSelection();
      linkRangeRef.current=selection?.rangeCount&&editor.contains(selection.anchorNode)?selection.getRangeAt(0).cloneRange():null;
      setLinkUrl("");setLinkError("");setLinkOpen(true);
      return;
    }
    document.execCommand(command,false,null);
    handleEditorInput();
  };
  function insertLink() {
    let url;
    try {url=new URL(linkUrl.trim());if(!["https:","http:"].includes(url.protocol))throw new Error();}
    catch {setLinkError("Enter a valid HTTP or HTTPS URL.");return;}
    const editor=editorRef.current;
    if(!editor)return;
    editor.focus();
    const selection=window.getSelection();
    let range=linkRangeRef.current;
    if(!range||!editor.contains(range.startContainer)||!editor.contains(range.endContainer)){
      range=document.createRange();range.selectNodeContents(editor);range.collapse(false);
    }
    selection.removeAllRanges();selection.addRange(range);
    if(range.collapsed){
      const anchor=document.createElement("a");anchor.href=url.href;anchor.textContent=url.href;range.insertNode(anchor);range.setStartAfter(anchor);range.collapse(true);selection.removeAllRanges();selection.addRange(range);
    }else document.execCommand("createLink",false,url.href);
    linkRangeRef.current=null;setLinkOpen(false);setLinkUrl("");setLinkError("");handleEditorInput();
  }

  // Copy rich text when the browser supports it; plain text is always provided too.
  const copyEmail = async () => {
    const editor = editorRef.current;
    if (!editor) return;
    const plain=`To: ${to}\nSubject: ${subject}\n\n${editor.innerText}`;
    const body=document.createDocumentFragment();
    const allowed=new Set(["B","STRONG","I","EM","U","BR","DIV","P","UL","OL","LI","A","SPAN"]);
    function clean(node,parent) {
      if(node.nodeType===Node.TEXT_NODE){parent.append(document.createTextNode(node.textContent||""));return;}
      if(node.nodeType!==Node.ELEMENT_NODE||["SCRIPT","STYLE","IFRAME","OBJECT"].includes(node.tagName))return;
      const tag=node.tagName;
      if(tag==="A"){
        let href;try{href=new URL(node.getAttribute("href")||"");}catch{}
        if(href&&["https:","http:"].includes(href.protocol)){
          const anchor=document.createElement("a");anchor.href=href.href;parent.append(anchor);
          for(const child of node.childNodes)clean(child,anchor);return;
        }
      }
      if(allowed.has(tag)&&tag!=="A"){
        const out=document.createElement(tag.toLowerCase());
        if(tag==="SPAN"){
          // Contenteditable can encode browser toolbar formatting in inline styles.
          if(node.style.fontWeight==="bold"||Number(node.style.fontWeight)>=600)out.style.fontWeight="bold";
          if(node.style.fontStyle==="italic")out.style.fontStyle="italic";
          if(node.style.textDecorationLine.includes("underline")||node.style.textDecoration.includes("underline"))out.style.textDecoration="underline";
        }
        parent.append(out);for(const child of node.childNodes)clean(child,out);return;
      }
      for(const child of node.childNodes)clean(child,parent);
    }
    const html=document.createElement("div");
    for(const line of ["To: "+to,"Subject: "+subject]){
      const row=document.createElement("div");row.textContent=line;html.append(row);
    }
    html.append(document.createElement("br"));for(const node of editor.childNodes)clean(node,body);html.append(body);
    try {
      if(typeof ClipboardItem!=="undefined"&&navigator.clipboard?.write){
        await navigator.clipboard.write([new ClipboardItem({"text/plain":new Blob([plain],{type:"text/plain"}),"text/html":new Blob([html.innerHTML],{type:"text/html"})})]);
        setStatusMessage("Email copied with formatting and links. Nothing sent.");
        return;
      }
    }catch{/* plain-text fallback below */}
    try{await navigator.clipboard.writeText(plain);setStatusMessage("Copied plain text; formatting is unavailable in this browser.");}
    catch{setStatusMessage("Unable to copy email. Check clipboard permissions.");}
  };

  // Generate / Regenerate email via POST /outreach/{leadId}
  const regenerateEmail = async () => {
    const editor = editorRef.current;
    if (!editor) return;

    const cleanSubject = subject.trim();
    const serviceOffered = cleanSubject || "AI Sales Intelligence Platform";

    if (!leadId) {
      isHydratingRef.current = true;
      editor.innerText="Hello,\n\nI am reaching out regarding "+serviceOffered+". Would a brief conversation be useful?\n\nBest regards,";
      syncCounts();
      isHydratingRef.current = false;
      return;
    }

    setLoading(true);
    setStatusMessage("");
    isHydratingRef.current = true;

    try {
      const res = await fetch(`${API_BASE}/outreach/${leadId}`, {
        method: "POST",
        headers: getSessionHeaders(),
        credentials: "include",
        body: JSON.stringify({
          service_offered: serviceOffered,
          tone: "professional",
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to generate outreach");
      }

      const data = await res.json();
      if (data?.plan) {
        const nextSubject =
          data.plan.subject && data.plan.subject !== "Exploring string"
            ? data.plan.subject
            : cleanSubject || `Outreach for ${selectedLead?.name || `Lead #${leadId}`}`;

        setSubject(nextSubject);
        if (data.plan.email_body) {
          editor.innerText = data.plan.email_body;
        }
        setStatusMessage("Generated new AI outreach plan.");
      }
    } catch {
      setStatusMessage("Could not reach backend; updated local draft.");
    } finally {
      syncCounts();
      isHydratingRef.current = false;
      setLoading(false);
    }
  };

  // Manual save fallback
  const saveEdits = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    const bodyText = editorRef.current?.innerText || "";
    await persistOutreach(subject, bodyText, { manual: true });
  };

  // Clear email
  const clearEmail = () => {
    const editor = editorRef.current;
    if (!editor) return;

    if (window.confirm("Are you sure you want to clear the email?")) {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      isHydratingRef.current = true;
      editor.innerHTML = "";
      syncCounts();
      isHydratingRef.current = false;
      hasUserEditedRef.current = true;
      setSaveState("idle");
      setStatusMessage("");
      if (leadId) {
        persistOutreach(subject, "", { manual: false });
      }
    }
  };

  const requestAiSuggestion = async () => {
    if (!leadId || aiBusy) return;
    setAiBusy(true);
    try {
      const response=await fetch(`${API_BASE}/auth/outreach/${leadId}/suggested-draft`,{method:"POST",headers:getSessionHeaders(),credentials:"include"});
      if (!response.ok) throw new Error();
      const draft=await response.json();
      shouldRevealAiRef.current=true;
       setPendingSuggestion(draft);
      setStatusMessage(draft.source==="gemini_opt_in"?"AI draft is ready to review. It has not been saved or sent.":"AI draft is unavailable; a local template is ready instead.");
    } catch { setStatusMessage("AI draft is unavailable; keep editing the local template."); }
    finally { setAiBusy(false); }
  };

  return (
    <main className="workspace-page outreach-page">
      <header className="page-heading lead-title-row"><div><h1>Outreach</h1><p>{selectedLead?"Compose a draft for "+(selectedLead.name||selectedLead.company_name):"Create and edit outreach emails."}</p></div>{loading?<span role="status">Loading…</span>:saveState==="saving"?<span role="status">Saving…</span>:saveState==="saved"?<span role="status">Saved</span>:null}</header>
      <div className="email-generator">
        {statusMessage && (
          <p
            className="status-banner"
            style={{
              marginBottom: "12px",
              color: saveState === "error" ? "var(--danger)" : "var(--accent-ink)",
              fontSize: "0.9rem",
            }}
          >
            {statusMessage}
          </p>
        )}

        {leadId && <div className="email-actions" style={{marginBottom:"1rem"}}>
          <button className="button-secondary" type="button" disabled={aiBusy} onClick={requestAiSuggestion}>{aiBusy?"Requesting AI draft...":"Request AI draft (opt-in)"}</button>
        </div>}
        {pendingSuggestion && <section ref={aiResultRef} tabIndex={-1} className="surface scroll-mt-24" aria-label="Suggested AI outreach draft" style={{padding:".85rem",marginBottom:"1rem"}}>
          <strong>Suggested next action: {pendingSuggestion.next_action || pendingSuggestion.action}</strong>
          <p>Source: {pendingSuggestion.source==="gemini_opt_in"?"Gemini (opt-in)":"Local rule-based template"}. Your current draft is unchanged.</p>
          <p><strong>{pendingSuggestion.subject}</strong></p>
          <p style={{whiteSpace:"pre-line",overflowWrap:"anywhere"}}>{pendingSuggestion.body}</p>
          <div className="email-actions"><button className="button-secondary" type="button" onClick={()=>applySuggestedDraft(pendingSuggestion)}>Use suggested draft</button></div>
        </section>}

        <div className="email-form">
          {/* Recipient */}
          <div className="form-group">
            <label htmlFor="recipient">To</label>
            <input
              id="recipient"
              type="email"
              placeholder="Enter recipient email address"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>

          {/* Subject */}
          <div className="form-group">
            <label htmlFor="subject">Subject</label>
            <input
              id="subject"
              type="text"
              placeholder="Enter email subject"
              value={subject}
              onChange={handleSubjectChange}
            />
          </div>

          {/* Email Editor */}
          <div className="form-group">
            <label>Email Body</label>

            <div className="editor-container">
              {/* Toolbar */}
              <div className="toolbar">
                <button
                  type="button"
                  title="Bold"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatText("bold")}
                >
                  <b>B</b>
                </button>

                <button
                  type="button"
                  title="Italic"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatText("italic")}
                >
                  <i>I</i>
                </button>

                <button
                  type="button"
                  title="Underline"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatText("underline")}
                >
                  <u>U</u>
                </button>

                <span className="toolbar-divider"></span>

                <button
                  type="button"
                  className="link-button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatText("createLink")}
                >
                  Link
                </button>
              </div>

              {linkOpen&&<div className="outreach-link-form"><label>Link URL<input type="url" aria-label="Link URL" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)} placeholder="https://example.com"/></label><button className="button-secondary" type="button" onClick={insertLink}>Insert link</button><button className="button-secondary" type="button" onClick={()=>{setLinkOpen(false);setLinkError("");}}>Cancel</button>{linkError&&<span role="alert">{linkError}</span>}</div>}

              {/* Editable Email Body */}
              <div
                ref={editorRef}
                className="email-body"
                contentEditable
                suppressContentEditableWarning={true}
                onInput={handleEditorInput}
                role="textbox" aria-label="Email body" aria-multiline="true"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="editor-footer">
            <span>
              {leadId
                ? "Changes auto-save after you pause typing"
                : "Edit your email before copying"}
            </span>
            <span>
              {wordCount} words · {charCount} characters
            </span>
          </div>

          {/* Actions */}
          <div className="email-actions">
            <button
              type="button"
              className="copy-button"
              onClick={copyEmail}
            >
              Copy Email
            </button>

            <button
              type="button"
              className="regenerate-button"
              onClick={regenerateEmail}
              disabled={loading}
            >
              {loading ? "Generating..." : "Generate / Regenerate"}
            </button>

            <button
              type="button"
              className="clear-button"
              onClick={clearEmail}
            >
              Clear
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

export default EmailGenerator;
