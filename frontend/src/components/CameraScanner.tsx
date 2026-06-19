import { useCallback, useRef, useState } from "react"
import { Camera as CameraIcon, ImagePlus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api-errors"
import { recognizeImage } from "@/services/api"
import { fileToCompressedBase64 } from "@/lib/image-utils"
import {
  canUseLiveCameraPreview,
  getUserMediaCompat,
  isMobileDevice,
} from "@/lib/media"

export type ScanResult = {
  product_name: string
  firm: string
  article: string
  price: string
  quantity_oct: string
  quantity_usp: string
}

type CameraScannerProps = {
  onScanComplete: (data: ScanResult) => void
}

type ScannerStatus = "idle" | "loading" | "error" | "result"

export function CameraScanner({ onScanComplete }: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const isMobile = isMobileDevice()
  const livePreviewAvailable = canUseLiveCameraPreview()

  const [status, setStatus] = useState<ScannerStatus>("idle")
  const [statusMessage, setStatusMessage] = useState(
    "Сфотографируйте ценник или загрузите фото",
  )
  const [lastResult, setLastResult] = useState<ScanResult | null>(null)
  const [cameraActive, setCameraActive] = useState(false)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  const recognizeFromBase64 = async (imageBase64: string) => {
    setStatus("loading")
    setStatusMessage("Распознавание на сервере...")
    setLastResult(null)

    const result = await recognizeImage(imageBase64)
    setLastResult(result)
    setStatus("result")
    setStatusMessage("Распознавание завершено")
    onScanComplete(result)
  }

  const startCamera = async () => {
    if (!livePreviewAvailable) {
      cameraInputRef.current?.click()
      return
    }

    try {
      setStatus("loading")
      setStatusMessage("Запуск камеры...")
      const stream = await getUserMediaCompat({
        video: { facingMode: "environment" },
        audio: false,
      })
      streamRef.current = stream
      setCameraActive(true)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setStatus("idle")
      setStatusMessage("Наведите камеру на ценник и нажмите «Сканировать»")
    } catch {
      setStatus("error")
      setStatusMessage(
        "Нет доступа к камере. Сфотографируйте ценник или загрузите фото.",
      )
      stopCamera()
    }
  }

  const captureAndRecognize = async () => {
    const video = videoRef.current
    if (!video?.videoWidth) return

    try {
      setStatus("loading")
      setStatusMessage("Съёмка...")
      const canvas = document.createElement("canvas")
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height)
      const imageBase64 = await fileToCompressedBase64(
        await dataUrlToFile(canvas.toDataURL("image/jpeg", 0.92)),
      )
      await recognizeFromBase64(imageBase64)
    } catch (error) {
      setStatus("error")
      setStatusMessage(
        getApiErrorMessage(error, "Ошибка распознавания"),
      )
    }
  }

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setStatus("error")
      setStatusMessage("Выберите файл изображения")
      return
    }

    try {
      stopCamera()
      const imageBase64 = await fileToCompressedBase64(file)
      await recognizeFromBase64(imageBase64)
    } catch (error) {
      setStatus("error")
      setStatusMessage(
        getApiErrorMessage(error, "Ошибка распознавания"),
      )
    }
  }

  const statusColor =
    status === "error"
      ? "#ef4444"
      : status === "result"
        ? "#22c55e"
        : status === "loading"
          ? "#eab308"
          : "#94a3b8"

  return (
    <div className="flex flex-col gap-4">
      {cameraActive && (
        <video
          ref={videoRef}
          playsInline
          muted
          style={{
            width: "100%",
            maxWidth: "480px",
            borderRadius: "8px",
            border: "1px solid #334155",
            backgroundColor: "#000",
          }}
        />
      )}

      <p className="m-0 text-sm" style={{ color: statusColor }}>
        {statusMessage}
      </p>

      {lastResult && (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <div>
            <strong>Товар:</strong> {lastResult.product_name || "—"}
          </div>
          <div>
            <strong>Фирма:</strong> {lastResult.firm || "—"}
          </div>
          <div>
            <strong>Артикул:</strong> {lastResult.article || "—"}
          </div>
          <div>
            <strong>Закупочная цена:</strong> {lastResult.price || "—"}
          </div>
          <div>
            <strong>Октябрьский:</strong> {lastResult.quantity_oct || "—"} ·{" "}
            <strong>Успенский:</strong> {lastResult.quantity_usp || "—"}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {cameraActive ? (
          <>
            <Button
              type="button"
              onClick={captureAndRecognize}
              disabled={status === "loading"}
            >
              {status === "loading" ? "Обработка..." : "Сканировать"}
            </Button>
            <Button type="button" variant="ghost" onClick={stopCamera}>
              Выключить
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              disabled={status === "loading"}
              onClick={() =>
                livePreviewAvailable && !isMobile
                  ? startCamera()
                  : cameraInputRef.current?.click()
              }
            >
              <CameraIcon className="mr-1 size-4" />
              {status === "loading" ? "Обработка..." : "Сфотографировать"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={status === "loading"}
              onClick={() => galleryInputRef.current?.click()}
            >
              <ImagePlus className="mr-1 size-4" />
              Загрузить фото
            </Button>
          </>
        )}
      </div>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileSelect}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileSelect}
      />
    </div>
  )
}

async function dataUrlToFile(dataUrl: string): Promise<File> {
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  return new File([blob], "capture.jpg", { type: "image/jpeg" })
}
