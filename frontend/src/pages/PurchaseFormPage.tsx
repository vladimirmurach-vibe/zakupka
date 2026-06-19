import { format } from "date-fns"
import { ArrowLeft } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { dateInputToISO } from "@/lib/date-utils"
import useCustomToast from "@/hooks/useCustomToast"
import { useCreatePurchase } from "@/hooks/usePurchases"

export default function PurchaseFormPage() {
  const navigate = useNavigate()
  const createPurchase = useCreatePurchase()
  const { showErrorToast } = useCustomToast()
  const [title, setTitle] = useState("")
  const [purchaseDate, setPurchaseDate] = useState(
    format(new Date(), "yyyy-MM-dd"),
  )
  const [fieldError, setFieldError] = useState<string | null>(null)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setFieldError(null)

    const trimmedTitle =
      title.trim() || `Закупка ${format(new Date(), "dd.MM.yyyy")}`

    if (!purchaseDate.trim()) {
      setFieldError("Укажите дату закупки")
      showErrorToast("Укажите дату закупки")
      return
    }

    const isoDate = dateInputToISO(purchaseDate)
    if (!isoDate) {
      setFieldError("Некорректная дата")
      showErrorToast("Некорректная дата закупки")
      return
    }

    try {
      const purchase = await createPurchase.mutateAsync({
        title: trimmedTitle,
        purchase_date: isoDate,
      })
      navigate(`/purchase/${purchase.id}`)
    } catch {
      // Ошибка показана в useCreatePurchase
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2 mb-2">
          <Link to="/">
            <ArrowLeft />
            Назад
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">Новая закупка</h1>
        <p className="text-sm text-muted-foreground">
          Укажите название и дату закупки
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">Название</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Закупка от 15 июня"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="purchase_date">Дата закупки</Label>
          <Input
            id="purchase_date"
            type="date"
            value={purchaseDate}
            onChange={(e) => {
              setPurchaseDate(e.target.value)
              setFieldError(null)
            }}
            required
          />
          {fieldError && (
            <p className="text-sm text-destructive">{fieldError}</p>
          )}
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={createPurchase.isPending}>
            {createPurchase.isPending ? "Сохранение..." : "Сохранить"}
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link to="/">Отмена</Link>
          </Button>
        </div>
      </form>
    </div>
  )
}
