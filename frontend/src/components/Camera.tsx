import { useCallback, useRef, useState } from "react"
import { Camera as CameraIcon, ImagePlus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { fileToCompressedBase64 } from "@/lib/image-utils"
import {
  canUseLiveCameraPreview,
  getUserMediaCompat,
  isMobileDevice,
} from "@/lib/media"

type CameraProps = {
  className?: string
  photoPreview?: string | null
  onPhotoCapture?: (base64: string) => void
  onPhotoRemove?: () => void
}

export function Camera({
  className,
  photoPreview,
  onPhotoCapture,
  onPhotoRemove,
}: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const isMobile = isMobileDevice()
  const livePreviewAvailable = canUseLiveCameraPreview()

  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [isLoadingFile, setIsLoadingFile] = useState(false)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  const startCamera = async () => {
    setCameraError(null)
    if (!livePreviewAvailable) {
      cameraInputRef.current?.click()
      return
    }

    try {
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
    } catch {
      setCameraError(
        "Нет доступа к камере. Используйте кнопку «Сфотографировать» или загрузку из галереи.",
      )
      stopCamera()
    }
  }

  const capturePhoto = async () => {
    const video = videoRef.current
    if (!video?.videoWidth) return

    const canvas = document.createElement("canvas")
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext("2d")?.drawImage(video, 0, 0)
    const compressed = await fileToCompressedBase64(
      await dataUrlToFile(canvas.toDataURL("image/jpeg", 0.92)),
    )
    onPhotoCapture?.(compressed)
    stopCamera()
  }

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setCameraError("Выберите файл изображения")
      return
    }

    setIsLoadingFile(true)
    setCameraError(null)
    try {
      const compressed = await fileToCompressedBase64(file)
      onPhotoCapture?.(compressed)
      stopCamera()
    } catch {
      setCameraError("Не удалось загрузить фото")
    } finally {
      setIsLoadingFile(false)
    }
  }

  if (photoPreview) {
    return (
      <div className="space-y-2">
        <img
          src={photoPreview}
          alt="Фото товара"
          className="w-full max-w-[480px] rounded-lg border object-cover"
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onPhotoRemove}>
            Удалить фото
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => galleryInputRef.current?.click()}
          >
            <ImagePlus className="mr-1 size-4" />
            Заменить
          </Button>
        </div>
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

  return (
    <div className="space-y-3">
      {cameraActive && (
        <>
          <video
            ref={videoRef}
            playsInline
            muted
            className={className}
            style={{
              width: "100%",
              maxWidth: "480px",
              borderRadius: "8px",
              border: "1px solid var(--border)",
              backgroundColor: "#000",
            }}
          />
          <div className="flex flex-wrap gap-2">
            {onPhotoCapture && (
              <Button type="button" onClick={capturePhoto}>
                Сфотографировать
              </Button>
            )}
            <Button type="button" variant="outline" onClick={stopCamera}>
              Выключить камеру
            </Button>
          </div>
        </>
      )}

      {!cameraActive && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={isLoadingFile}
            onClick={() =>
              livePreviewAvailable && !isMobile
                ? startCamera()
                : cameraInputRef.current?.click()
            }
          >
            <CameraIcon className="mr-1 size-4" />
            {isLoadingFile ? "Загрузка..." : "Сфотографировать"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isLoadingFile}
            onClick={() => galleryInputRef.current?.click()}
          >
            <ImagePlus className="mr-1 size-4" />
            Загрузить из галереи
          </Button>
          {livePreviewAvailable && isMobile && (
            <Button type="button" variant="ghost" onClick={startCamera}>
              Прямой эфир (HTTPS)
            </Button>
          )}
        </div>
      )}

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

      {cameraError && (
        <p className="text-sm text-destructive">{cameraError}</p>
      )}

      {!cameraActive && !cameraError && !livePreviewAvailable && (
        <p className="text-sm text-muted-foreground">
          По адресу HTTP камера открывается через системное приложение. Кнопка
          «Сфотографировать» работает в Chrome на телефоне.
        </p>
      )}
    </div>
  )
}

async function dataUrlToFile(dataUrl: string): Promise<File> {
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  return new File([blob], "capture.jpg", { type: "image/jpeg" })
}
