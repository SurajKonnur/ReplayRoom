import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { SessionRecord } from '../shared/types';
import { request } from '../shared/messaging';
import '../styles/index.css';

function Popup() {
  const [tab, setTab] = useState<chrome.tabs.Tab>(); const [active, setActive] = useState<SessionRecord>(); const [count, setCount] = useState(0); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [consent, setConsent] = useState(false);
  const refresh = async () => { const [current] = await chrome.tabs.query({ active: true, currentWindow: true }); setTab(current); if (current.id) { const state = await request<{ active?: SessionRecord }>({ type: 'GET_STATE', tabId: current.id }); setActive(state.active); } const sessions = await request<SessionRecord[]>({ type: 'GET_SESSIONS' }); setCount(sessions.length); };
  useEffect(() => { void refresh().catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to read recording state.')); }, []);
  const recordable = Boolean(tab?.id && tab.url && /^https?:/.test(tab.url));
  async function toggle() { if (!tab?.id || !tab.url) return; setBusy(true); setError(''); try { if (active) await request({ type: 'STOP_RECORDING', tabId: tab.id }); else await request({ type: 'START_RECORDING', tabId: tab.id, url: tab.url }); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Action failed.'); } finally { setBusy(false); } }
  return <main className="popup shell">
    <header className="brand"><span className="brand-mark">R</span><span><b>ReplayRoom</b><small>SESSION DEBUGGER</small></span><button className="icon-button" title="Open dashboard" onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })}>↗</button></header>
    <div className="line"/>
    <section className="tab-card"><span className={`pulse ${active ? 'is-live' : ''}`}/><div><small>{active ? 'RECORDING SESSION' : 'CURRENT TAB'}</small><p>{tab?.title || (tab?.url ? new URL(tab.url).hostname : 'No active tab')}</p></div></section>
    {active && <div className="duration">● Recording started {new Date(active.startedAt).toLocaleTimeString()}</div>}
    {!active && recordable && <section className="record-disclosure" aria-labelledby="record-disclosure-title">
      <h2 id="record-disclosure-title">Before you record</h2>
      <p>ReplayRoom captures this page’s structure and visible text, supported interactions, page changes, and JavaScript errors. It does not make a video.</p>
      <p>Input fields are masked before saving. Sensitive details shown as ordinary page text may still be captured, so avoid recording sensitive pages.</p>
      <p>Session data is stored in this browser only and is not uploaded.</p>
      <label><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)}/> I understand and consent to recording this tab.</label>
    </section>}
    <button disabled={!recordable || busy || (!active && !consent)} onClick={() => void toggle()} className={`primary ${active ? 'stop' : ''}`}>{busy ? 'Working…' : active ? 'Stop recording' : 'Start recording'}</button>
    {!recordable && <p className="hint">Open an http or https page to record. Chrome system pages and the Web Store are restricted.</p>}
    {error && <p className="error-note">{error}</p>}
    <button className="sessions-link" onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })}><span>Open session dashboard</span><span>{count} saved →</span></button>
    <p className="privacy-foot">Recorded locally · Input values masked · No upload</p>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Popup />);
