export type HealthResponse = {
  service: string
  status: string
  timestamp: string
}

export type SpeechModeResponse = {
  available: boolean
  key: string
  label: string
}

export type TranscriptionResponse = {
  audioSize: number
  createdAt: string
  provider: string
  scenario: string
  text: string
}

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8080'
const apiBaseUrl = rawBaseUrl.replace(/\/$/, '')

async function apiRequest<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    headers: {
      Accept: 'application/json',
    },
    signal,
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return (await response.json()) as T
}

export const backendApi = {
  getHealth: (signal?: AbortSignal) =>
    apiRequest<HealthResponse>('/api/health', signal),
  getSpeechModes: (signal?: AbortSignal) =>
    apiRequest<SpeechModeResponse[]>('/api/speech/modes', signal),
  transcribeAudio: async (
    audio: Blob,
    options: { mode: string; scenario: string },
    signal?: AbortSignal,
  ) => {
    const formData = new FormData()

    formData.append('audio', audio, 'speech.wav')
    formData.append('mode', options.mode)
    formData.append('scenario', options.scenario)

    const response = await fetch(`${apiBaseUrl}/api/speech/transcriptions`, {
      body: formData,
      method: 'POST',
      signal,
    })

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`)
    }

    return (await response.json()) as TranscriptionResponse
  },
}
