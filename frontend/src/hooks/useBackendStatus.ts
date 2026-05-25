import { useCallback, useEffect, useState } from 'react'
import {
  backendApi,
  type HealthResponse,
  type SpeechModeResponse,
} from '../services/backendApi'

export type BackendStatus = 'checking' | 'connected' | 'disconnected'

export type BackendStatusState = {
  error: string | null
  health: HealthResponse | null
  lastCheckedAt: string | null
  modes: SpeechModeResponse[]
  status: BackendStatus
}

const requestTimeoutMs = 5000

const toErrorMessage = (error: unknown) => {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return '后端连接超时，请确认 Spring Boot 服务是否仍在运行。'
  }

  if (error instanceof TypeError) {
    return '无法连接后端，请确认 http://127.0.0.1:8080 已启动。'
  }

  if (error instanceof Error) {
    return error.message
  }

  return '后端连接失败。'
}

export function useBackendStatus() {
  const [state, setState] = useState<BackendStatusState>({
    error: null,
    health: null,
    lastCheckedAt: null,
    modes: [],
    status: 'checking',
  })

  const refresh = useCallback(async (showChecking = true) => {
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => {
      controller.abort()
    }, requestTimeoutMs)

    if (showChecking) {
      setState((current) => ({
        ...current,
        error: null,
        status: 'checking',
      }))
    }

    try {
      const [health, modes] = await Promise.all([
        backendApi.getHealth(controller.signal),
        backendApi.getSpeechModes(controller.signal),
      ])

      setState({
        error: null,
        health,
        lastCheckedAt: new Date().toISOString(),
        modes,
        status: 'connected',
      })
    } catch (error) {
      setState((current) => ({
        ...current,
        error: toErrorMessage(error),
        lastCheckedAt: new Date().toISOString(),
        status: 'disconnected',
      }))
    } finally {
      window.clearTimeout(timeoutId)
    }
  }, [])

  useEffect(() => {
    void refresh(false)

    const intervalId = window.setInterval(() => {
      void refresh(false)
    }, 30000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [refresh])

  return {
    ...state,
    refresh,
  }
}
