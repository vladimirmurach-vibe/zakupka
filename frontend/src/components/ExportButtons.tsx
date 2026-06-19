import { Printer } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import useCustomToast from "@/hooks/useCustomToast"
import { purchasesApi } from "@/services/purchases"

type ExportButtonsProps = {
  purchaseId: string
}

function getFilenameFromDisposition(disposition: string | undefined): string {
  if (!disposition) return "zakupka.zip"
  const match = disposition.match(/filename="?([^"]+)"?/)
  return match?.[1] ?? "zakupka.zip"
}

export function ExportButtons({ purchaseId }: ExportButtonsProps) {
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const { showErrorToast, showSuccessToast } = useCustomToast()

  const handleExport = async () => {
    setLoading(true)
    setProgress(0)

    try {
      const response = await purchasesApi.export(purchaseId, (percent) => {
        setProgress(percent)
      })

      const filename = getFilenameFromDisposition(
        response.headers["content-disposition"],
      )
      const url = URL.createObjectURL(response.data)
      const link = document.createElement("a")
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)

      showSuccessToast("Архив с DOCX скачан")
    } catch {
      showErrorToast("Не удалось экспортировать закупку")
    } finally {
      setLoading(false)
      setProgress(null)
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={loading}
        onClick={handleExport}
      >
        <Printer />
        {loading ? "Загрузка..." : "Открыть для печати"}
      </Button>
      {loading && (
        <div className="w-full min-w-[160px] space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all duration-200"
              style={{ width: `${progress ?? 10}%` }}
            />
          </div>
          {progress !== null && progress > 0 && (
            <p className="text-right text-xs text-muted-foreground">
              {progress}%
            </p>
          )}
        </div>
      )}
    </div>
  )
}
