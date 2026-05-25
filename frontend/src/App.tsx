import { useCallback, useMemo, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  BookOpen,
  CheckCircle2,
  ClipboardCopy,
  ClipboardList,
  Clock3,
  Cloud,
  GraduationCap,
  Mail,
  Mic,
  RefreshCw,
  RotateCcw,
  Server,
  Square,
  Trash2,
  UserRoundCog,
  Wand2,
  XCircle,
} from 'lucide-react'
import { useBackendSpeechRecognition } from './hooks/useBackendSpeechRecognition'
import { useBackendStatus } from './hooks/useBackendStatus'
import './App.css'

type ScenarioKey = 'general' | 'meeting' | 'email' | 'classroom'
type InputStatus = 'idle' | 'listening' | 'processing' | 'unsupported' | 'error'

type Scenario = {
  key: ScenarioKey
  label: string
  icon: LucideIcon
  description: string
}

const scenarios: Scenario[] = [
  {
    key: 'general',
    label: '普通输入',
    icon: Mic,
    description: '自然段落',
  },
  {
    key: 'meeting',
    label: '会议记录',
    icon: ClipboardList,
    description: '议题与待办',
  },
  {
    key: 'email',
    label: '邮件输入',
    icon: Mail,
    description: '正式表达',
  },
  {
    key: 'classroom',
    label: '课堂笔记',
    icon: GraduationCap,
    description: '条目整理',
  },
]

const vocabulary = ['Web Speech API', 'Vite', 'Spring Boot', '语音输入法']

const templates = [
  '今天下午三点开项目讨论会，记得带上需求文档和原型图。',
  '第一点完成前端页面。第二点实现语音识别。第三点准备答辩材料。',
  '您好，关于本次产品开发比赛，我们已经完成需求分析和前端框架搭建。',
]

const modeIconMap: Record<string, LucideIcon> = {
  backend: Server,
  browser: Server,
  cloud: Cloud,
  offline: Mic,
}

const formatCheckedTime = (value: string | null) => {
  if (!value) return '尚未检查'

  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value))
}

function App() {
  const [scenario, setScenario] = useState<ScenarioKey>('general')
  const [content, setContent] = useState(
    '今天下午三点开项目讨论会，记得带上需求文档和原型图。\n\n第一阶段完成语音输入主流程，第二阶段加入自定义词库和语音命令。',
  )
  const [lastContent, setLastContent] = useState(content)
  const [copied, setCopied] = useState(false)

  const backend = useBackendStatus()

  const handleSpeechResult = useCallback((transcript: string) => {
    setCopied(false)
    setContent((current) => {
      const nextTranscript = transcript.trim()
      if (!nextTranscript) return current

      setLastContent(current)

      const separator = current.trim()
        ? current.endsWith('\n')
          ? ''
          : '\n'
        : ''

      return `${current}${separator}${nextTranscript}`
    })
  }, [])

  const speech = useBackendSpeechRecognition({
    mode: 'offline',
    onFinalResult: handleSpeechResult,
    scenario,
  })

  const selectedScenario = scenarios.find((item) => item.key === scenario)!
  const charCount = content.replace(/\s/g, '').length
  const estimatedTypingSeconds = Math.ceil((charCount / 60) * 60)
  const savedSeconds = Math.max(0, estimatedTypingSeconds - 18)

  const speechModes = backend.modes.length
    ? backend.modes
    : [
        {
          available: false,
          key: 'offline',
          label: 'Offline Vosk model',
        },
      ]
  const offlineMode = backend.modes.find((mode) => mode.key === 'offline')
  const isOfflineReady = Boolean(offlineMode?.available)

  const status: InputStatus = !speech.isSupported
    ? 'unsupported'
    : speech.error
      ? 'error'
      : speech.isUploading
        ? 'processing'
        : speech.isRecording
        ? 'listening'
        : 'idle'

  const statusText = useMemo(() => {
    if (status === 'unsupported') return '不可用'
    if (status === 'error') return '需处理'
    if (status === 'processing') return '正在识别'
    if (status === 'listening') return '正在聆听'
    return '待输入'
  }, [status])

  const previewText = useMemo(() => {
    if (!speech.isSupported) return '当前浏览器不支持录音上传，请使用最新版 Chrome 或 Edge。'
    if (backend.status !== 'connected') return '请先启动后端服务，连接成功后即可开始识别。'
    if (!isOfflineReady) return '离线模型尚未安装，请先把 Vosk 中文模型放入 backend/models。'
    if (speech.error) return speech.error
    if (speech.isUploading) return '正在上传音频并等待后端识别结果...'
    if (speech.isRecording) return `正在录音 ${speech.elapsedSeconds}s，点击停止后开始识别。`
    return '离线识别已就绪'
  }, [
    backend.status,
    isOfflineReady,
    speech.elapsedSeconds,
    speech.error,
    speech.isRecording,
    speech.isSupported,
    speech.isUploading,
  ])

  const backendStatusText = useMemo(() => {
    if (backend.status === 'checking') return '检查中'
    if (backend.status === 'connected') return '后端已连接'
    return '后端未连接'
  }, [backend.status])

  const handleToggleListening = () => {
    if (!speech.isSupported || speech.isUploading) return

    if (speech.isRecording) {
      speech.stopRecognition()
      return
    }

    void speech.startRecognition()
  }

  const handleClear = () => {
    setLastContent(content)
    setContent('')
    setCopied(false)
    speech.reset()
  }

  const handleUndo = () => {
    setContent(lastContent)
    setCopied(false)
  }

  const handleTemplate = (template: string) => {
    setLastContent(content)
    setContent((current) => (current ? `${current}\n${template}` : template))
    setCopied(false)
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Voice Typing IME</p>
          <h1>语音输入法</h1>
        </div>
        <div className={`status-pill status-${status}`} aria-live="polite">
          <span></span>
          {statusText}
        </div>
      </header>

      <section className="scenario-strip" aria-label="输入场景">
        {scenarios.map((item) => {
          const Icon = item.icon
          return (
            <button
              className={item.key === scenario ? 'scenario active' : 'scenario'}
              key={item.key}
              onClick={() => setScenario(item.key)}
              type="button"
            >
              <Icon aria-hidden="true" size={18} />
              <span>{item.label}</span>
              <small>{item.description}</small>
            </button>
          )
        })}
      </section>

      <section className="workspace">
        <div className="editor-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">当前场景</p>
              <h2>{selectedScenario.label}</h2>
            </div>
            <div className="tool-row">
              <button
                className="icon-button"
                onClick={handleUndo}
                title="撤销"
                type="button"
              >
                <RotateCcw aria-hidden="true" size={18} />
              </button>
              <button
                className="icon-button"
                onClick={handleCopy}
                title="复制全文"
                type="button"
              >
                <ClipboardCopy aria-hidden="true" size={18} />
              </button>
              <button
                className="icon-button danger"
                onClick={handleClear}
                title="清空"
                type="button"
              >
                <Trash2 aria-hidden="true" size={18} />
              </button>
            </div>
          </div>

          <textarea
            aria-label="语音输入文本"
            className="text-editor"
            onChange={(event) => {
              setLastContent(content)
              setContent(event.target.value)
              setCopied(false)
            }}
            value={content}
          />

          <div className="editor-footer">
            <div className="live-preview" aria-live="polite">
              <Wand2 aria-hidden="true" size={18} />
              <span>{previewText}</span>
            </div>
            {copied && <span className="copy-feedback">已复制</span>}
          </div>
        </div>

        <aside className="side-rail">
          <section className="control-panel">
            <button
              className={`mic-button ${speech.isRecording ? 'active' : ''}`}
              disabled={
                !speech.isSupported ||
                speech.isUploading ||
                backend.status !== 'connected' ||
                !isOfflineReady
              }
              onClick={handleToggleListening}
              type="button"
            >
              {speech.isRecording ? (
                <Square aria-hidden="true" size={28} />
              ) : (
                <Mic aria-hidden="true" size={30} />
              )}
              <span>
                {!speech.isSupported
                  ? '不可用'
                  : speech.isUploading
                    ? '识别中'
                    : speech.isRecording
                      ? '停止离线识别'
                      : backend.status !== 'connected'
                        ? '后端未连接'
                        : !isOfflineReady
                          ? '离线模型缺失'
                          : '开始离线识别'}
              </span>
            </button>

            <div className="metric-grid">
              <div className="metric">
                <BookOpen aria-hidden="true" size={18} />
                <strong>{charCount}</strong>
                <span>字数</span>
              </div>
              <div className="metric">
                <Clock3 aria-hidden="true" size={18} />
                <strong>{estimatedTypingSeconds}s</strong>
                <span>键入估算</span>
              </div>
              <div className="metric">
                <UserRoundCog aria-hidden="true" size={18} />
                <strong>{savedSeconds}s</strong>
                <span>节省时间</span>
              </div>
            </div>
          </section>

          <section className="rail-section backend-card">
            <div className="section-title">
              <h3>后端服务</h3>
              <button
                className="refresh-button"
                onClick={() => void backend.refresh()}
                title="刷新连接状态"
                type="button"
              >
                <RefreshCw aria-hidden="true" size={15} />
              </button>
            </div>

            <div className={`connection-status backend-${backend.status}`}>
              {backend.status === 'connected' ? (
                <CheckCircle2 aria-hidden="true" size={18} />
              ) : backend.status === 'checking' ? (
                <RefreshCw aria-hidden="true" size={18} />
              ) : (
                <XCircle aria-hidden="true" size={18} />
              )}
              <div>
                <strong>{backendStatusText}</strong>
                <span>{formatCheckedTime(backend.lastCheckedAt)}</span>
              </div>
            </div>

            {backend.error && <p className="backend-error">{backend.error}</p>}

            <div className="mode-list">
              {speechModes.map((mode) => {
                const ModeIcon = modeIconMap[mode.key] ?? Cloud

                return (
                  <div className="mode-item" key={mode.key}>
                    <ModeIcon aria-hidden="true" size={17} />
                    <span>{mode.label}</span>
                    <strong>{mode.available ? '可用' : '未配置'}</strong>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="rail-section">
            <div className="section-title">
              <h3>自定义词库</h3>
              <span>{vocabulary.length}</span>
            </div>
            <div className="word-list">
              {vocabulary.map((word) => (
                <span key={word}>{word}</span>
              ))}
            </div>
          </section>

          <section className="rail-section">
            <div className="section-title">
              <h3>常用模板</h3>
            </div>
            <div className="template-list">
              {templates.map((template) => (
                <button
                  key={template}
                  onClick={() => handleTemplate(template)}
                  type="button"
                >
                  {template}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </section>
    </main>
  )
}

export default App
