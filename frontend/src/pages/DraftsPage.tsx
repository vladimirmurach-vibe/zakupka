import { ArrowLeft, Pencil, Trash2 } from "lucide-react"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import useCustomToast from "@/hooks/useCustomToast"
import { useDrafts, useRemoveDraft } from "@/hooks/useDrafts"

function getMissingFields(item: {
  product_name: string
  purchase_price: number
  sale_price: number
}): string[] {
  const missing: string[] = []
  if (!item.product_name.trim()) missing.push("название")
  if (!item.purchase_price) missing.push("закуп. цена")
  if (!item.sale_price) missing.push("цена продажи")
  return missing
}

export default function DraftsPage() {
  const { data, isLoading, isError } = useDrafts()
  const removeDraft = useRemoveDraft()
  const { showSuccessToast } = useCustomToast()

  const drafts = data?.data ?? []

  const handleDelete = (item: (typeof drafts)[number]) => {
    removeDraft.mutate(
      { itemId: item.id, purchaseId: item.purchase_id },
      { onSuccess: () => showSuccessToast("Черновик удалён") },
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2 mb-2">
          <Link to="/">
            <ArrowLeft />
            К закупкам
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">Черновики</h1>
        <p className="text-sm text-muted-foreground">
          Нажмите «Редактировать», чтобы дозаполнить обязательные поля
        </p>
      </div>

      {isLoading && <p className="text-muted-foreground">Загрузка...</p>}
      {isError && (
        <p className="text-destructive">Не удалось загрузить черновики</p>
      )}
      {!isLoading && drafts.length === 0 && (
        <p className="text-muted-foreground">Черновиков нет</p>
      )}

      <div className="space-y-3">
        {drafts.map((item) => {
          const missing = getMissingFields(item)
          const isDeleting =
            removeDraft.isPending && removeDraft.variables?.itemId === item.id
          return (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex gap-3">
                {item.photo_base64 ? (
                  <img
                    src={item.photo_base64}
                    alt=""
                    className="size-16 shrink-0 rounded-md border object-cover"
                  />
                ) : (
                  <div className="size-16 shrink-0 rounded-md bg-muted" />
                )}
                <div>
                  <p className="font-medium">
                    {item.product_name || "Без названия"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {missing.length
                      ? `Не заполнено: ${missing.join(", ")}`
                      : "Готово к завершению"}
                  </p>
                  {item.supplier_article && (
                    <p className="text-sm text-muted-foreground">
                      Артикул: {item.supplier_article}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" asChild>
                  <Link
                    to={`/purchase/${item.purchase_id}/add-position?itemId=${item.id}`}
                  >
                    <Pencil />
                    Редактировать
                  </Link>
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isDeleting}
                  onClick={() => handleDelete(item)}
                >
                  <Trash2 />
                  Удалить
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
