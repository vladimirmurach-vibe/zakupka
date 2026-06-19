import { FileText, Plus } from "lucide-react"
import { Link } from "react-router-dom"

import { PurchaseCard } from "@/components/PurchaseCard"
import { Button } from "@/components/ui/button"
import useCustomToast from "@/hooks/useCustomToast"
import {
  useClosedPurchases,
  useClosePurchase,
  useOpenPurchases,
} from "@/hooks/usePurchases"

export default function PurchasesPage() {
  const openQuery = useOpenPurchases()
  const closedQuery = useClosedPurchases()
  const closePurchase = useClosePurchase()
  const { showSuccessToast } = useCustomToast()

  const purchases = openQuery.data?.data ?? []
  const closedPurchases = closedQuery.data?.data ?? []

  const handleClose = (id: string) => {
    closePurchase.mutate(id, {
      onSuccess: () => showSuccessToast("Закупка закрыта"),
    })
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Закупки</h1>
          <p className="text-sm text-muted-foreground">
            Открытые и закрытые закупки
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/drafts">
              <FileText />
              Черновики
            </Link>
          </Button>
          <Button asChild>
            <Link to="/purchase/new">
              <Plus />
              Новая закупка
            </Link>
          </Button>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Открытые</h2>
        {openQuery.isLoading && (
          <p className="text-sm text-muted-foreground">Загрузка...</p>
        )}
        {openQuery.isError && (
          <p className="text-sm text-destructive">
            Не удалось загрузить закупки
          </p>
        )}
        {!openQuery.isLoading && purchases.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Нет активных закупок. Создайте новую закупку.
          </p>
        )}
        <div className="grid gap-4">
          {purchases.map((purchase) => (
            <PurchaseCard
              key={purchase.id}
              purchase={purchase}
              onClose={handleClose}
              closing={
                closePurchase.isPending &&
                closePurchase.variables === purchase.id
              }
            />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Закрытые</h2>
        {closedQuery.isLoading && (
          <p className="text-sm text-muted-foreground">Загрузка...</p>
        )}
        {!closedQuery.isLoading && closedPurchases.length === 0 && (
          <p className="text-sm text-muted-foreground">Нет закрытых закупок</p>
        )}
        <div className="grid gap-4">
          {closedPurchases.map((purchase) => (
            <PurchaseCard key={purchase.id} purchase={purchase} />
          ))}
        </div>
      </section>
    </div>
  )
}
