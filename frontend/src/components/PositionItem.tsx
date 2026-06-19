import type { PurchaseItem } from "@/services/purchases"

type PositionItemProps = {
  item: PurchaseItem
}

function formatQty(value: number): string {
  return value > 0 ? String(value) : "—"
}

export function PositionItem({ item }: PositionItemProps) {
  const quantity = item.quantity_oct + item.quantity_usp
  const lineTotal = item.purchase_price * quantity
  const isClearance =
    item.discount_price != null && item.discount_price > 0

  return (
    <div className="flex items-start gap-4 rounded-lg border p-4">
      {item.photo_base64 && (
        <img
          src={item.photo_base64}
          alt=""
          className="size-16 shrink-0 rounded-md border object-cover"
        />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium">{item.product_name || "—"}</p>
        {item.firm && (
          <p className="text-sm text-muted-foreground">Фирма: {item.firm}</p>
        )}
        {item.supplier_article && (
          <p className="text-sm text-muted-foreground">
            Артикул: {item.supplier_article}
          </p>
        )}
        {item.description && (
          <p className="text-sm text-muted-foreground">{item.description}</p>
        )}
        <p className="text-sm text-muted-foreground">
          {isClearance ? "Распродажа" : "Основной"} · Окт:{" "}
          {formatQty(item.quantity_oct)} · Усп: {formatQty(item.quantity_usp)}
        </p>
        <p className="text-sm text-muted-foreground">
          Закуп: {item.purchase_price.toLocaleString("ru-RU")} ₽ · Продажа:{" "}
          {item.sale_price.toLocaleString("ru-RU")} ₽
          {isClearance &&
            ` · Скидка: ${item.discount_price!.toLocaleString("ru-RU")} ₽`}
        </p>
      </div>
      <div className="shrink-0 text-right font-medium">
        {lineTotal.toLocaleString("ru-RU")} ₽
      </div>
    </div>
  )
}
