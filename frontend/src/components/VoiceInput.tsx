import { useCallback, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api-errors"
import { isSpeechRecognitionSupported } from "@/lib/media"
import { recognizeText } from "@/services/api"
import type { ScanResult } from "@/components/CameraScanner"

type VoiceInputProps = {
  onRecognize: (data: ScanResult) => void
}

type VoiceStatus = "idle" | "listening" | "loading" | "error"

const SILENCE_MS = 4000

type SpeechResultList = {
  length: number
  [index: number]: {
    isFinal: boolean
    [altIndex: number]: { transcript: string }
  }
}

type SpeechRecognitionInstance = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: SpeechResultEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

function getSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionInstance
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

type SpeechResultEvent = {
  resultIndex: number
  results: SpeechResultList
}

function buildFinalTranscript(results: SpeechResultList): string {
  const parts: string[] = []
  for (let i = 0; i < results.length; i++) {
    if (results[i].isFinal) {
      const piece = (results[i][0]?.transcript ?? "").trim()
      if (piece) {
        parts.push(piece)
      }
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim()
}

function getInterimTranscript(results: SpeechResultList): string {
  for (let i = results.length - 1; i >= 0; i--) {
    if (!results[i].isFinal) {
      return (results[i][0]?.transcript ?? "").trim()
    }
  }
  return ""
}

export function VoiceInput({ onRecognize }: VoiceInputProps) {
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const isListeningRef = useRef(false)
  const finalTranscriptRef = useRef("")
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onRecognizeRef = useRef(onRecognize)
  const isProcessingRef = useRef(false)

  const canUseSpeech =
    window.isSecureContext && isSpeechRecognitionSupported()

  const [status, setStatus] = useState<VoiceStatus>("idle")
  const [statusMessage, setStatusMessage] = useState("")
  const [finalTranscript, setFinalTranscript] = useState("")
  const [interimHint, setInterimHint] = useState("")

  onRecognizeRef.current = onRecognize

  const clearFinalTranscript = useCallback(() => {
    finalTranscriptRef.current = ""
    setFinalTranscript("")
    setInterimHint("")
  }, [])

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
  }, [])

  const processTranscript = useCallback(
    async (text: string) => {
      if (isProcessingRef.current) return

      const trimmed = text.trim()

      if (!trimmed) {
        clearFinalTranscript()
        setStatus("error")
        setStatusMessage("Речь не распознана. Попробуйте ещё раз.")
        return
      }

      isProcessingRef.current = true
      setStatus("loading")
      setStatusMessage(`Обработка: «${trimmed}»`)

      try {
        const result = await recognizeText(trimmed)
        onRecognizeRef.current(result)
        setStatus("idle")
        setStatusMessage("Поля заполнены по голосу")
      } catch (error) {
        setStatus("error")
        setStatusMessage(
          getApiErrorMessage(error, "Ошибка при разборе фразы"),
        )
      } finally {
        isProcessingRef.current = false
        clearFinalTranscript()
      }
    },
    [clearFinalTranscript],
  )

  const stopListening = useCallback(() => {
    if (!isListeningRef.current) return
    isListeningRef.current = false
    clearSilenceTimer()
    setInterimHint("")
    recognitionRef.current?.stop()
  }, [clearSilenceTimer])

  const scheduleSilenceStop = useCallback(() => {
    clearSilenceTimer()
    silenceTimerRef.current = setTimeout(() => {
      stopListening()
    }, SILENCE_MS)
  }, [clearSilenceTimer, stopListening])

  useEffect(() => {
    if (!canUseSpeech) return

    const SpeechRecognitionCtor = getSpeechRecognition()
    if (!SpeechRecognitionCtor) return

    const recognition = new SpeechRecognitionCtor()
    recognition.lang = "ru-RU"
    recognition.continuous = false
    recognition.interimResults = true

    recognition.onresult = (event) => {
      const finals = buildFinalTranscript(event.results)
      finalTranscriptRef.current = finals
      setFinalTranscript(finals)

      const interim = getInterimTranscript(event.results)
      setInterimHint(interim)

      if (finals || interim) {
        scheduleSilenceStop()
      }
    }

    recognition.onerror = (event) => {
      if (event.error === "aborted") return
      isListeningRef.current = false
      clearSilenceTimer()
      setInterimHint("")
      setStatus("error")
      if (event.error === "not-allowed") {
        setStatusMessage("Нет доступа к микрофону")
      } else if (event.error === "no-speech") {
        setStatusMessage("Речь не обнаружена. Попробуйте ещё раз.")
      } else {
        setStatusMessage(`Ошибка микрофона: ${event.error}`)
      }
    }

    recognition.onend = () => {
      if (isProcessingRef.current) return

      setInterimHint("")
      const text = finalTranscriptRef.current.trim()
      if (text) {
        isListeningRef.current = false
        void processTranscript(text)
      } else if (!isProcessingRef.current) {
        isListeningRef.current = false
        setStatus("idle")
      }
    }

    recognitionRef.current = recognition

    return () => {
      isListeningRef.current = false
      clearSilenceTimer()
      recognition.onresult = null
      recognition.onerror = null
      recognition.onend = null
      recognition.stop()
      recognitionRef.current = null
    }
  }, [canUseSpeech, clearSilenceTimer, processTranscript, scheduleSilenceStop])

  const startListening = () => {
    if (!canUseSpeech) {
      setStatus("error")
      setStatusMessage(
        window.isSecureContext
          ? "Голосовой ввод не поддерживается. Используйте Chrome."
          : "Откройте https://[IP]:3000 для голосового ввода.",
      )
      return
    }
    if (!recognitionRef.current || status === "loading") return

    try {
      clearFinalTranscript()
      isListeningRef.current = true
      setStatus("listening")
      setStatusMessage(
        "Говорите свободно, например: «кроссовки Nike, артикул 123, цена пять тысяч, 10 в Октябрьский и 10 в Успенский»",
      )
      recognitionRef.current.start()
    } catch {
      isListeningRef.current = false
      setStatus("error")
      setStatusMessage("Не удалось запустить микрофон")
    }
  }

  const handleButtonClick = () => {
    if (status === "listening") {
      stopListening()
    } else {
      startListening()
    }
  }

  return (
    <div className="flex min-w-[220px] flex-col gap-3 rounded-lg border p-3">
      <Button
        type="button"
        onClick={handleButtonClick}
        disabled={status === "loading" || !canUseSpeech}
        variant={status === "listening" ? "destructive" : "default"}
      >
        {status === "listening"
          ? "Остановить"
          : status === "loading"
            ? "Обработка..."
            : "Диктовать"}
      </Button>

      {!canUseSpeech && (
        <p className="text-sm text-muted-foreground">
          {window.isSecureContext
            ? "Голосовой ввод недоступен в этом браузере. Используйте Chrome."
            : "Для голоса откройте сайт по HTTPS: https://[IP]:3000"}
        </p>
      )}

      {status === "listening" && (
        <p className="text-sm font-medium text-amber-500">
          Слушаю...
          {interimHint ? (
            <span className="ml-1 font-normal text-muted-foreground">
              ({interimHint})
            </span>
          ) : null}
        </p>
      )}

      {(status === "listening" || finalTranscript) && (
        <div className="min-h-10 rounded-md border bg-muted p-2 text-sm">
          {finalTranscript || "Текст появится здесь..."}
        </div>
      )}

      {statusMessage && status !== "listening" && (
        <p
          className={`text-sm ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}
        >
          {statusMessage}
        </p>
      )}
    </div>
  )
}
