import api from "./api"
import type { PurchaseItem } from "./purchases"

export type PurchaseItemCreatePayload = {
  product_name: string
  firm?: string | null
  supplier_article?: string | null
  description?: string | null
  purchase_price?: number
  sale_price?: number
  discount_price?: number | null
  quantity_oct?: number
  quantity_usp?: number
  photo_base64?: string | null
  is_draft?: boolean
}

export type PurchaseItemUpdatePayload = Partial<PurchaseItemCreatePayload>

export const itemsApi = {
  create(purchaseId: string, payload: PurchaseItemCreatePayload) {
    return api.post<PurchaseItem>(`/purchases/${purchaseId}/items`, payload)
  },

  update(itemId: string, payload: PurchaseItemUpdatePayload) {
    return api.put<PurchaseItem>(`/items/${itemId}`, payload)
  },

  remove(itemId: string) {
    return api.delete<{ message: string }>(`/items/${itemId}`)
  },

  completeDraft(itemId: string) {
    return api.post<PurchaseItem>(`/items/${itemId}/complete-draft`)
  },
}
