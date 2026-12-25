import { useState } from 'react'
import CodeEditor from './components/CodeEditor'
import AnalysisPanel from './components/AnalysisPanel'
import './App.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8001'

const LANGUAGES = [
  'python', 'javascript', 'typescript', 'java', 'c', 'cpp',
  'csharp', 'go', 'rust', 'php', 'ruby', 'swift', 'kotlin',
]

export default function App() {
  const [code, setCode] = useState('')
  const [language, setLanguage] = useState('python')
  const [result, setResult] = useState(null)
  const [activeAction, setActiveAction] = useState(null) // 'analyze'|'explain'|'convert'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [convertTo, setConvertTo] = useState('javascript')
  const [mobileTab, setMobileTab] = useState('editor')

  // The source language is hidden from the target list, so if both match,
  // use the first option left, which is what the dropdown shows.
  const targets = LANGUAGES.filter(l => l !== language)
  const target = targets.includes(convertTo) ? convertTo : targets[0]

  async function callAPI(endpoint, body) {
    setLoading(true)
    setError(null)
    setResult(null)
    setMobileTab('results') // Auto-switch to results tab on mobile
    try {
      const res = await fetch(`${API}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (data?.error) throw new Error(data.error)
      if (!res.ok || !data) throw new Error(`The server returned an unexpected response (${res.status})`)
      setResult({ type: endpoint, data })
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function handleAnalyze() {
    if (!code.trim()) return
    setActiveAction('analyze')
    callAPI('analyze', { code, language })
  }

  function handleExplain() {
    if (!code.trim()) return
    setActiveAction('explain')
    callAPI('explain', { code, language })
  }

  function handleConvert() {
    if (!code.trim()) return
    setActiveAction('convert')
    callAPI('convert', { code, from_language: language, to_language: target })
  }

  return (
    <div className="cs-layout">
      {/* Top bar */}
      <header className="cs-topbar">
        <div className="cs-brand">
          <span className="cs-brand-icon">🔬</span>
          <span className="cs-brand-name">CodeSage</span>
        </div>

        <div className="cs-controls">
          <div className="cs-select-wrap">
            <label className="cs-label">Language</label>
            <select
              className="cs-select"
              value={language}
              onChange={e => setLanguage(e.target.value)}
            >
              {LANGUAGES.map(l => (
                <option key={l} value={l}>{l.charAt(0).toUpperCase() + l.slice(1)}</option>
              ))}
            </select>
          </div>

          <button
            className="cs-btn cs-btn-primary"
            onClick={handleAnalyze}
            disabled={loading || !code.trim()}
          >
            {loading && activeAction === 'analyze' ? <span className="cs-spin" /> : '🔍'} Review
          </button>

          <button
            className="cs-btn cs-btn-secondary"
            onClick={handleExplain}
            disabled={loading || !code.trim()}
          >
            {loading && activeAction === 'explain' ? <span className="cs-spin" /> : '📖'} Explain
          </button>

          <div className="cs-convert-group">
            <span className="cs-label">Convert to</span>
            <select
              className="cs-select cs-select-sm"
              value={target}
              onChange={e => setConvertTo(e.target.value)}
            >
              {targets.map(l => (
                <option key={l} value={l}>{l.charAt(0).toUpperCase() + l.slice(1)}</option>
              ))}
            </select>
            <button
              className="cs-btn cs-btn-secondary"
              onClick={handleConvert}
              disabled={loading || !code.trim()}
            >
              {loading && activeAction === 'convert' ? <span className="cs-spin" /> : '🔄'} Convert
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="cs-mobile-tabs">
        <button
          className={`cs-mobile-tab-btn ${mobileTab === 'editor' ? 'active' : ''}`}
          onClick={() => setMobileTab('editor')}
        >
          📝 Editor
        </button>
        <button
          className={`cs-mobile-tab-btn ${mobileTab === 'results' ? 'active' : ''}`}
          onClick={() => setMobileTab('results')}
        >
          📊 Results
          {result && <span className="cs-tab-dot" />}
        </button>
      </div>

      {/* Body: editor | results */}
      <div className="cs-body">
        <div className={`cs-editor-pane ${mobileTab === 'editor' ? 'active' : 'inactive'}`}>
          <CodeEditor
            code={code}
            language={language}
            onChange={setCode}
          />
        </div>

        <div className={`cs-result-pane ${mobileTab === 'results' ? 'active' : 'inactive'}`}>
          <AnalysisPanel
            result={result}
            loading={loading}
            error={error}
            activeAction={activeAction}
          />
        </div>
      </div>
    </div>
  )
}

