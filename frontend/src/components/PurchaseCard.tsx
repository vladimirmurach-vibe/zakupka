import { format } from "date-fns"
import { ru } from "date-fns/locale"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { Purchase } from "@/services/purchases"

type PurchaseCardProps = {
  purchase: Purchase
  onClose?: (id: string) => void
  closing?: boolean
}

export function PurchaseCard({ purchase, onClose, closing }: PurchaseCardProps) {
  const dateLabel = format(new Date(purchase.purchase_date), "d MMMM yyyy", {
    locale: ru,
  })

  return (
    <Card className="transition-colors hover:bg-accent/40">
      <Link to={`/purchase/${purchase.id}`} className="block">
        <CardHeader>
          <CardTitle>{purchase.title || "Без названия"}</CardTitle>
          <CardDescription>{dateLabel}</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Позиций: {purchase.items_count}
          </span>
          <span className="font-medium">
            {purchase.total_amount.toLocaleString("ru-RU")} ₽
          </span>
        </CardContent>
      </Link>
      {onClose && !purchase.closed && (
        <CardFooter className="border-t pt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={closing}
            onClick={(e) => {
              e.preventDefault()
              onClose(purchase.id)
            }}
          >
            {closing ? "Закрытие..." : "Закрыть"}
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}
