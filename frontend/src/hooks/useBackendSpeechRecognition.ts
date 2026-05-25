import { useCallback, useEffect, useRef, useState } from 'react'
import {
  backendApi,
  type TranscriptionResponse,
} from '../services/backendApi'

type RecognitionStatus = 'idle' | 'recording' | 'uploading' | 'error'

type UseBackendSpeechRecognitionOptions = {
  mode: string
  onFinalResult?: (transcript: string) => void
  scenario: string
}

type BrowserWindowWithAudioContext = Window & {
  AudioContext?: typeof AudioContext
  webkitAudioContext?: typeof AudioContext
}

const targetSampleRate = 16000

const toErrorMessage = (error: unknown) => {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') {
      return '麦克风权限被拒绝，请允许浏览器使用麦克风。'
    }

    if (error.name === 'NotFoundError') {
      return '没有检测到可用麦克风，请检查设备连接。'
    }
  }

  if (error instanceof TypeError) {
    return '无法连接后端离线识别服务，请确认 Spring Boot 服务正在运行。'
  }

  if (error instanceof Error) {
    return error.message
  }

  return '语音识别失败，请稍后重试。'
}

const getAudioContextConstructor = () => {
  if (typeof window === 'undefined') return undefined

  const currentWindow = window as BrowserWindowWithAudioContext

  return currentWindow.AudioContext ?? currentWindow.webkitAudioContext
}

const downsampleBuffer = (
  buffer: Float32Array,
  sourceSampleRate: number,
  outputSampleRate: number,
) => {
  if (outputSampleRate === sourceSampleRate) {
    return buffer
  }

  const sampleRateRatio = sourceSampleRate / outputSampleRate
  const newLength = Math.round(buffer.length / sampleRateRatio)
  const result = new Float32Array(newLength)
  let offsetResult = 0
  let offsetBuffer = 0

  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio)
    let accumulator = 0
    let count = 0

    for (
      let index = offsetBuffer;
      index < nextOffsetBuffer && index < buffer.length;
      index += 1
    ) {
      accumulator += buffer[index]
      count += 1
    }

    result[offsetResult] = accumulator / count
    offsetResult += 1
    offsetBuffer = nextOffsetBuffer
  }

  return result
}

const mergeAudioBuffers = (buffers: Float32Array[]) => {
  const length = buffers.reduce((sum, buffer) => sum + buffer.length, 0)
  const result = new Float32Array(length)
  let offset = 0

  buffers.forEach((buffer) => {
    result.set(buffer, offset)
    offset += buffer.length
  })

  return result
}

const writeString = (view: DataView, offset: number, value: string) => {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index))
  }
}

const encodeWav = (samples: Float32Array, sampleRate: number) => {
  const bytesPerSample = 2
  const blockAlign = bytesPerSample
  const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample)
  const view = new DataView(buffer)

  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + samples.length * bytesPerSample, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeString(view, 36, 'data')
  view.setUint32(40, samples.length * bytesPerSample, true)

  let offset = 44

  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    offset += bytesPerSample
  }

  return new Blob([view], { type: 'audio/wav' })
}

export function useBackendSpeechRecognition({
  mode,
  onFinalResult,
  scenario,
}: UseBackendSpeechRecognitionOptions) {
  const audioContextRef = useRef<AudioContext | null>(null)
  const buffersRef = useRef<Float32Array[]>([])
  const onFinalResultRef = useRef(onFinalResult)
  const modeRef = useRef(mode)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const sampleRateRef = useRef(targetSampleRate)
  const scenarioRef = useRef(scenario)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [lastTranscription, setLastTranscription] =
    useState<TranscriptionResponse | null>(null)
  const [status, setStatus] = useState<RecognitionStatus>('idle')
  const [isSupported] = useState(
    () =>
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      Boolean(getAudioContextConstructor()),
  )

  const isRecording = status === 'recording'
  const isUploading = status === 'uploading'

  useEffect(() => {
    onFinalResultRef.current = onFinalResult
  }, [onFinalResult])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    scenarioRef.current = scenario
  }, [scenario])

  useEffect(() => {
    if (!isRecording) return undefined

    const intervalId = window.setInterval(() => {
      setElapsedSeconds((current) => current + 1)
    }, 1000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [isRecording])

  const releaseRecordingResources = useCallback(() => {
    processorRef.current?.disconnect()
    sourceRef.current?.disconnect()
    streamRef.current?.getTracks().forEach((track) => {
      track.stop()
    })

    void audioContextRef.current?.close()

    audioContextRef.current = null
    processorRef.current = null
    sourceRef.current = null
    streamRef.current = null
  }, [])

  useEffect(() => {
    return () => {
      releaseRecordingResources()
    }
  }, [releaseRecordingResources])

  const reset = useCallback(() => {
    setError(null)
    setElapsedSeconds(0)
    setLastTranscription(null)
    setStatus('idle')
  }, [])

  const uploadAudio = useCallback(async (audio: Blob) => {
    if (!audio.size) {
      setError('没有录到有效音频，请靠近麦克风后重试。')
      setStatus('error')
      return
    }

    setStatus('uploading')

    try {
      const transcription = await backendApi.transcribeAudio(audio, {
        mode: modeRef.current,
        scenario: scenarioRef.current,
      })

      setLastTranscription(transcription)
      setStatus('idle')
      setError(null)
      onFinalResultRef.current?.(transcription.text)
    } catch (uploadError) {
      setError(toErrorMessage(uploadError))
      setStatus('error')
    }
  }, [])

  const startRecognition = useCallback(async () => {
    const AudioContextConstructor = getAudioContextConstructor()

    if (!isSupported || !AudioContextConstructor) {
      setError('当前浏览器不支持离线录音，请使用最新版 Chrome 或 Edge。')
      setStatus('error')
      return false
    }

    if (isRecording || isUploading) {
      return true
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      })
      const audioContext = new AudioContextConstructor()
      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)

      buffersRef.current = []
      sampleRateRef.current = audioContext.sampleRate
      audioContextRef.current = audioContext
      processorRef.current = processor
      sourceRef.current = source
      streamRef.current = stream

      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        const inputData = event.inputBuffer.getChannelData(0)
        buffersRef.current.push(new Float32Array(inputData))
      }

      source.connect(processor)
      processor.connect(audioContext.destination)

      setElapsedSeconds(0)
      setError(null)
      setLastTranscription(null)
      setStatus('recording')

      return true
    } catch (startError) {
      setError(toErrorMessage(startError))
      setStatus('error')
      releaseRecordingResources()
      return false
    }
  }, [isRecording, isSupported, isUploading, releaseRecordingResources])

  const stopRecognition = useCallback(() => {
    if (!isRecording) return

    const mergedSamples = mergeAudioBuffers(buffersRef.current)
    const downsampledSamples = downsampleBuffer(
      mergedSamples,
      sampleRateRef.current,
      targetSampleRate,
    )
    const audio = encodeWav(downsampledSamples, targetSampleRate)

    releaseRecordingResources()
    void uploadAudio(audio)
  }, [isRecording, releaseRecordingResources, uploadAudio])

  return {
    elapsedSeconds,
    error,
    isRecording,
    isSupported,
    isUploading,
    lastTranscription,
    reset,
    startRecognition,
    status,
    stopRecognition,
  }
}
