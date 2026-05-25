import { useCallback, useEffect, useRef, useState } from 'react'

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition

type BrowserSpeechRecognition = {
  continuous: boolean
  interimResults: boolean
  lang: string
  maxAlternatives: number
  onend: (() => void) | null
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null
  onstart: (() => void) | null
  abort: () => void
  start: () => void
  stop: () => void
}

type BrowserSpeechRecognitionAlternative = {
  transcript: string
  confidence: number
}

type BrowserSpeechRecognitionResult = {
  isFinal: boolean
  length: number
  item: (index: number) => BrowserSpeechRecognitionAlternative
  [index: number]: BrowserSpeechRecognitionAlternative
}

type BrowserSpeechRecognitionResultList = {
  length: number
  item: (index: number) => BrowserSpeechRecognitionResult
  [index: number]: BrowserSpeechRecognitionResult
}

type BrowserSpeechRecognitionEvent = Event & {
  resultIndex: number
  results: BrowserSpeechRecognitionResultList
}

type BrowserSpeechRecognitionErrorEvent = Event & {
  error: string
  message?: string
}

declare global {
  interface Window {
    SpeechRecognition?: BrowserSpeechRecognitionConstructor
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor
  }
}

export type UseSpeechRecognitionOptions = {
  continuous?: boolean
  interimResults?: boolean
  lang?: string
  onFinalResult?: (transcript: string) => void
}

export type UseSpeechRecognitionReturn = {
  error: string | null
  finalTranscript: string
  interimTranscript: string
  isListening: boolean
  isSupported: boolean
  resetTranscript: () => void
  startListening: () => boolean
  stopListening: () => void
}

const getSpeechRecognitionConstructor = () => {
  if (typeof window === 'undefined') return undefined

  return window.SpeechRecognition ?? window.webkitSpeechRecognition
}

const formatTranscript = (value: string) =>
  value.replace(/\s+/g, ' ').replace(/\s+([，。！？、；：])/g, '$1').trim()

const getErrorMessage = (error: string) => {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return '麦克风权限被拒绝，请允许浏览器使用麦克风。'
    case 'no-speech':
      return '没有检测到语音，请靠近麦克风后重试。'
    case 'audio-capture':
      return '没有检测到可用麦克风，请检查设备连接。'
    case 'network':
      return '语音识别服务连接失败，请检查网络后重试。'
    case 'aborted':
      return '语音识别已停止。'
    default:
      return '语音识别暂时不可用，请稍后重试。'
  }
}

export function useSpeechRecognition({
  continuous = true,
  interimResults = true,
  lang = 'zh-CN',
  onFinalResult,
}: UseSpeechRecognitionOptions = {}): UseSpeechRecognitionReturn {
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const onFinalResultRef = useRef(onFinalResult)
  const manuallyStoppedRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [finalTranscript, setFinalTranscript] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [isSupported, setIsSupported] = useState(
    () => Boolean(getSpeechRecognitionConstructor()),
  )

  useEffect(() => {
    onFinalResultRef.current = onFinalResult
  }, [onFinalResult])

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort()
      recognitionRef.current = null
    }
  }, [])

  const resetTranscript = useCallback(() => {
    setFinalTranscript('')
    setInterimTranscript('')
    setError(null)
  }, [])

  const stopListening = useCallback(() => {
    manuallyStoppedRef.current = true
    recognitionRef.current?.stop()
    setIsListening(false)
    setInterimTranscript('')
  }, [])

  const startListening = useCallback(() => {
    const SpeechRecognition = getSpeechRecognitionConstructor()

    if (!SpeechRecognition) {
      setIsSupported(false)
      setError('当前浏览器不支持语音识别，请使用最新版 Chrome 或 Edge。')
      return false
    }

    if (recognitionRef.current) {
      return true
    }

    manuallyStoppedRef.current = false
    setIsSupported(true)
    setError(null)
    setInterimTranscript('')

    const recognition = new SpeechRecognition()
    recognition.continuous = continuous
    recognition.interimResults = interimResults
    recognition.lang = lang
    recognition.maxAlternatives = 1

    recognition.onstart = () => {
      setIsListening(true)
      setError(null)
    }

    recognition.onend = () => {
      recognitionRef.current = null
      setIsListening(false)
      setInterimTranscript('')
    }

    recognition.onerror = (event) => {
      if (manuallyStoppedRef.current && event.error === 'aborted') return

      setError(getErrorMessage(event.error))
      setIsListening(false)
      setInterimTranscript('')
    }

    recognition.onresult = (event) => {
      let finalText = ''
      let interimText = ''

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result[0]?.transcript ?? result.item(0)?.transcript ?? ''

        if (result.isFinal) {
          finalText += transcript
        } else {
          interimText += transcript
        }
      }

      const nextInterim = formatTranscript(interimText)
      setInterimTranscript(nextInterim)

      const nextFinal = formatTranscript(finalText)
      if (!nextFinal) return

      setFinalTranscript((current) =>
        current ? `${current}\n${nextFinal}` : nextFinal,
      )
      onFinalResultRef.current?.(nextFinal)
    }

    recognitionRef.current = recognition

    try {
      recognition.start()
      return true
    } catch {
      recognitionRef.current = null
      setIsListening(false)
      setError('语音识别启动失败，请刷新页面后重试。')
      return false
    }
  }, [continuous, interimResults, lang])

  return {
    error,
    finalTranscript,
    interimTranscript,
    isListening,
    isSupported,
    resetTranscript,
    startListening,
    stopListening,
  }
}
