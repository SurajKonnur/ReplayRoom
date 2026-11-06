import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Replayer } from 'rrweb';
import type { SessionRecord, StoredEvent } from '../shared/types';
import { request } from '../shared/messaging';
import { correlateErrors } from '../recording/correlation';
import { errorMessage, isRecordedError } from '../recording/errors';
import { sanitizeReplayEvents } from '../recording/sanitize-replay';
import { createBugReport, createSessionExport } from '../recording/report';
import 'rrweb/dist/style.css';
import '../styles/index.css';

type Detail = { session?: SessionRecord; events: StoredEvent[] };
function Dashboard() {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [selected, setSelected] = useState<Detail>();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'sessions' | 'errors'>('sessions');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [report, setReport] = useState('');
  const [sessionExport, setSessionExport] = useState('');
  const replayRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Replayer | undefined>(undefined);

  async function load() {
    setLoading(true);
    try { setSessions(await request<SessionRecord[]>({ type: 'GET_SESSIONS' })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load sessions.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!selected?.session || !replayRef.current) return;
    playerRef.current?.destroy(); replayRef.current.replaceChildren();
    const events = sanitizeReplayEvents(selected.events.map((row) => row.event));
    let observer: ResizeObserver | undefined;
    if (events.length) {
      try {
        const player = new Replayer(events, { root: replayRef.current, showWarning: false });
        player.pause(0); playerRef.current = player; setPlaying(false); setPosition(0);
        const stage = replayRef.current;
        const fitReplay = () => {
          const wrapper = stage.querySelector<HTMLElement>('.replayer-wrapper');
          const frame = wrapper?.querySelector<HTMLIFrameElement>('iframe');
          if (!wrapper || !frame || stage.clientWidth === 0 || stage.clientHeight === 0) return;
          const meta = events.find((event) => event.type === 4)?.data as { width?: number; height?: number } | undefined;
          const width = Number(meta?.width) || Number(frame.getAttribute('width')) || 1280;
          const height = Number(meta?.height) || Number(frame.getAttribute('height')) || 720;
          const scale = Math.min((stage.clientWidth - 24) / width, (stage.clientHeight - 24) / height, 1);
          frame.width = String(width); frame.height = String(height); frame.style.display = 'block';
          wrapper.style.width = `${width}px`; wrapper.style.height = `${height}px`;
          wrapper.style.flex = 'none'; wrapper.style.transform = `scale(${Math.max(scale, 0.05)})`;
          wrapper.style.transformOrigin = 'center center';
        };
        observer = new ResizeObserver(() => requestAnimationFrame(fitReplay));
        observer.observe(stage);
        requestAnimationFrame(fitReplay);
        window.setTimeout(fitReplay, 50);
        player.on('start', () => setPlaying(true));
        player.on('pause', () => setPlaying(false));
      } catch (e) { setError(e instanceof Error ? `Replay could not be initialized: ${e.message}` : 'Replay could not be initialized.'); }
    }
    return () => { observer?.disconnect(); playerRef.current?.destroy(); playerRef.current = undefined; };
  }, [selected]);

  const filtered = useMemo(() => sessions.filter((s) =>
    (tab !== 'errors' || s.errorCount > 0) && `${s.origin} ${new Date(s.startedAt).toLocaleString()}`.toLowerCase().includes(search.toLowerCase()),
  ), [sessions, search, tab]);
  const events = selected?.events ?? [];
  const errors = selected ? correlateErrors(selected.events.map(({ event }) => event)) : [];
  const selectedDuration = selected?.session ? Math.max(0, (selected.session.endedAt ?? Date.now()) - selected.session.startedAt) : 0;

  async function selectSession(session: SessionRecord) {
    setError('');
    try { setSelected(await request<Detail>({ type: 'GET_SESSION', sessionId: session.id })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load session.'); }
  }
  async function removeSession(id: string) {
    if (!confirm('Delete this session and its recorded events? This cannot be undone.')) return;
    try { await request({ type: 'DELETE_SESSION', sessionId: id }); if (selected?.session?.id === id) setSelected(undefined); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not delete this session.'); }
  }
  function exportReport() {
    if (selected?.session) setReport(JSON.stringify(createBugReport(selected.session, selected.events), null, 2));
  }
  function reviewSessionExport() {
    if (selected?.session) setSessionExport(JSON.stringify(createSessionExport(selected.session, selected.events), null, 2));
  }
  function downloadReport() {
    const blob = new Blob([report], { type: 'application/json' }); const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `replayroom-${selected?.session?.id ?? 'report'}.json`; link.click(); URL.revokeObjectURL(url); setReport('');
  }
  function downloadSessionExport() {
    if (!selected?.session || !sessionExport) return;
    const blob = new Blob([sessionExport], { type: 'application/json' }); const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `replayroom-session-${selected.session.id}.json`; link.click(); URL.revokeObjectURL(url); setSessionExport('');
  }
  function seekToIndex(index: number) {
    const row = events[index]; if (!row) return;
    playerRef.current?.pause(row.time - (events[0]?.time ?? row.time)); setPosition(index); setPlaying(false);
  }
  function togglePlayback() {
    const player = playerRef.current; if (!player) return;
    if (playing) player.pause(); else player.play(); setPlaying(!playing);
  }
  function seek(event: React.ChangeEvent<HTMLInputElement>) { seekToIndex(Number(event.target.value)); }

  return <div className="app-shell">
    <aside className="sidebar">
      <header className="brand"><span className="brand-mark">R</span><span><b>ReplayRoom</b><small>SESSION DEBUGGER</small></span></header>
      <div className="nav-label">WORKSPACE</div>
      <button className={`nav-item ${tab === 'sessions' ? 'active' : ''}`} onClick={() => { setTab('sessions'); setSelected(undefined); }}><span>▦</span> Sessions</button>
      <button className={`nav-item ${tab === 'errors' ? 'active' : ''}`} onClick={() => { setTab('errors'); setSelected(undefined); }}><span>⌁</span> Errors</button>
      <div className="sidebar-bottom"><div className="local-badge"><span className="green-dot"/> Local storage only</div><small>ReplayRoom 0.1.0 · No data leaves this browser</small></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div><span className="eyebrow">DEBUG WORKSPACE</span><h1>{selected?.session ? 'Session inspection' : tab === 'errors' ? 'Error review' : 'Your sessions'}</h1></div><button className="secondary" onClick={() => void load()}>↻ Refresh</button></header>
      {error && <div className="banner-error">{error}<button onClick={() => setError('')}>×</button></div>}
      {!selected?.session ? <section className="content-area">
        <div className="toolbar"><div><h2>{tab === 'errors' ? 'Recorded errors' : 'Recent sessions'}</h2><p>{tab === 'errors' ? 'Sessions with captured JavaScript errors.' : 'Sessions stay in this browser and can be reviewed or deleted at any time.'}</p></div><label className="search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by site or date"/></label></div>
        {loading ? <div className="empty"><div className="spinner"/>Loading sessions…</div> : filtered.length === 0 ? <div className="empty"><div className="empty-icon">◷</div><h3>{sessions.length ? 'No matching sessions' : 'No recordings yet'}</h3><p>{sessions.length ? 'Try another site name or date.' : 'Open a supported website, click the ReplayRoom icon, and start a recording. Your first session will appear here.'}</p></div> : <div className="session-list">{filtered.map((s) => <button key={s.id} className="session-row" onClick={() => void selectSession(s)}><span className="site-icon">{s.origin.replace(/^https?:\/\//, '').slice(0, 1).toUpperCase()}</span><span className="session-name"><b>{new URL(s.origin).hostname}</b><small>{new Date(s.startedAt).toLocaleString()} · {Math.round(((s.endedAt ?? Date.now()) - s.startedAt) / 1000)} sec · {s.eventCount} events</small></span><span className="row-stats">{s.errorCount > 0 && <i className="severity">{s.errorCount} errors</i>}<i className={`status ${s.status}`}>{s.status}</i></span><span className="chevron">›</span></button>)}</div>}
      </section> : <section className="detail-area">
        <button className="back-link" onClick={() => { setSelected(undefined); setReport(''); setSessionExport(''); }}>← All sessions</button>
        <div className="detail-heading"><div><span className="eyebrow">{selected.session.status.toUpperCase()} · {new Date(selected.session.startedAt).toLocaleString()}</span><h2>{new URL(selected.session.origin).hostname}</h2><p>{selected.session.url}</p></div><div className="heading-actions"><button className="secondary" onClick={reviewSessionExport}>⇩ Download recording</button><button className="secondary" onClick={exportReport}>Review bug report</button><button className="danger-button" onClick={() => void removeSession(selected.session!.id)}>Delete session</button></div></div>
        <div className="viewer-grid">
          <section className="panel replay-panel"><div className="panel-title"><h3>Session replay</h3><span>{events.length} captured events</span></div><div ref={replayRef} className="replay-stage">{events.length === 0 && <div className="empty"><p>This session has no replay events.</p></div>}</div><div className="play-controls"><button className="play-button" disabled={!events.length} onClick={togglePlayback}>{playing ? 'Ⅱ' : '▶'}</button><input aria-label="Replay timeline" type="range" min="0" max={Math.max(1, events.length - 1)} value={Math.min(position, Math.max(0, events.length - 1))} onChange={seek}/><span>{events.length ? `${position + 1} / ${events.length}` : '0 / 0'}</span></div></section>
          <section className="panel inspector"><div className="panel-title"><h3>Session details</h3><span className="status complete">{selected.session.status}</span></div><div className="metric-grid"><div><small>DURATION</small><b>{Math.floor(selectedDuration / 60000)}m {Math.floor(selectedDuration / 1000) % 60}s</b></div><div><small>EVENTS</small><b>{selected.session.eventCount}</b></div><div><small>ERRORS</small><b className={selected.session.errorCount ? 'red' : ''}>{selected.session.errorCount}</b></div><div><small>CAPTURED</small><b>{events.length ? new Date(events[0]!.time).toLocaleTimeString() : '—'}</b></div></div>
            <h4 className="section-heading">Errors <span>{errors.length}</span></h4>{errors.length ? errors.map((item, i) => { const index = events.findIndex((row) => row.event === item.event); return <button className="error-card" key={`${item.event.timestamp}-${i}`} onClick={() => seekToIndex(index)}><span className="error-symbol">!</span><span><b>{errorMessage(item.event)}</b><small>{new Date(item.event.timestamp).toLocaleTimeString()} · {item.nearby.length} preceding events</small></span></button>; }) : <p className="quiet">No JavaScript errors were captured.</p>}
          </section>
        </div>
        <section className="panel timeline-panel"><div className="panel-title"><h3>Event timeline</h3><span>Oldest first · select an event to seek</span></div><div className="timeline">{events.map((row, index) => { const event = row.event; const isError = isRecordedError(event); const name = isError ? errorMessage(event) : event.type === 0 ? 'DOMContentLoaded' : event.type === 1 ? 'Page loaded' : event.type === 2 ? 'Initial page snapshot' : event.type === 3 ? 'Page interaction or DOM change' : event.type === 4 ? 'Page state metadata' : event.type === 5 ? 'Custom event' : `Recorded event · ${event.type}`; return <button key={row.index} className={`timeline-item ${isError ? 'timeline-error' : ''} ${index === position ? 'selected' : ''}`} onClick={() => seekToIndex(index)}><span className="timeline-rail"><i/></span><span className="timeline-time">{new Date(row.time).toLocaleTimeString()}</span><span className="timeline-title">{name}</span>{isError && <span className="severity">ERROR</span>}</button>; })}</div></section>
        <section className="panel event-inspector"><div className="panel-title"><h3>Event inspector</h3><span>{events[position] ? new Date(events[position]!.time).toLocaleTimeString() : 'Select an event'}</span></div><pre>{events[position] ? JSON.stringify(events[position]!.event.data, null, 2) : 'Select an event from the timeline to inspect its captured metadata.'}</pre></section>
      </section>}
    </main>
    {report && <div className="modal-backdrop"><div className="report-modal"><header><div><span className="eyebrow">SANITIZED EXPORT PREVIEW</span><h2>Review bug report</h2></div><button className="icon-button" onClick={() => setReport('')}>×</button></header><p>Review the JSON contents before downloading. Input fields are masked during capture; the report includes the page origin and captured event data.</p><textarea readOnly value={report}/><footer><button className="secondary" onClick={() => setReport('')}>Cancel</button><button className="primary compact" onClick={downloadReport}>Download JSON report</button></footer></div></div>}
    {sessionExport && <div className="modal-backdrop"><div className="report-modal"><header><div><span className="eyebrow">LOCAL RECORDING EXPORT</span><h2>Review recording before download</h2></div><button className="icon-button" aria-label="Close export review" onClick={() => setSessionExport('')}>×</button></header><p>This file contains the recorded page state and events needed to preserve this session. Input fields were masked during capture and page scripts are removed. Visible page text, URLs, and error messages can still contain private information. Review the contents before sharing. The file is saved only when you choose Download.</p><textarea aria-label="Recording export contents" readOnly value={sessionExport}/><footer><button className="secondary" onClick={() => setSessionExport('')}>Cancel</button><button className="primary compact" onClick={downloadSessionExport}>Download recording JSON</button></footer></div></div>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<Dashboard />);
