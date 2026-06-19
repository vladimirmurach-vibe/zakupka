import { format } from "date-fns"
import { ru } from "date-fns/locale"
import { ArrowLeft, Plus } from "lucide-react"
import { Link, useNavigate, useParams } from "react-router-dom"

import { ExportButtons } from "@/components/ExportButtons"
import { PositionItem } from "@/components/PositionItem"
import { Button } from "@/components/ui/button"
import useCustomToast from "@/hooks/useCustomToast"
import {
  useClosePurchase,
  useDeletePurchase,
  usePurchase,
} from "@/hooks/usePurchases"

export default function PurchaseDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: purchase, isLoading, isError } = usePurchase(id)
  const closePurchase = useClosePurchase()
  const deletePurchase = useDeletePurchase()
  const { showSuccessToast } = useCustomToast()

  if (isLoading) {
    return <p className="text-muted-foreground">Загрузка...</p>
  }

  if (isError || !purchase) {
    return <p className="text-destructive">Закупка не найдена</p>
  }

  const dateLabel = format(new Date(purchase.purchase_date), "d MMMM yyyy", {
    locale: ru,
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Button variant="ghost" size="sm" asChild className="-ml-2">
            <Link to="/">
              <ArrowLeft />
              К списку
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">
            {purchase.title || "Без названия"}
          </h1>
          <p className="text-sm text-muted-foreground">{dateLabel}</p>
          <p className="text-sm">
            {purchase.closed ? "Закрыта" : "Открыта"} · {purchase.items_count}{" "}
            поз. · {purchase.total_amount.toLocaleString("ru-RU")} ₽
          </p>
        </div>
        <ExportButtons purchaseId={purchase.id} />
      </div>

      <div className="flex flex-wrap gap-2">
        {!purchase.closed && (
          <>
            <Button asChild>
              <Link to={`/purchase/${purchase.id}/add-position`}>
                <Plus />
                Добавить позицию
              </Link>
            </Button>
            <Button
              variant="secondary"
              disabled={closePurchase.isPending}
              onClick={() =>
                closePurchase.mutate(purchase.id, {
                  onSuccess: () => showSuccessToast("Закупка закрыта"),
                })
              }
            >
              Закрыть закупку
            </Button>
          </>
        )}
        <Button
          variant="destructive"
          disabled={deletePurchase.isPending}
          onClick={() =>
            deletePurchase.mutate(purchase.id, {
              onSuccess: () => navigate("/"),
            })
          }
        >
          Удалить
        </Button>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Позиции</h2>
        {purchase.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Позиций пока нет</p>
        ) : (
          purchase.items.map((item) => (
            <PositionItem key={item.id} item={item} />
          ))
        )}
      </section>
    </div>
  )
}
