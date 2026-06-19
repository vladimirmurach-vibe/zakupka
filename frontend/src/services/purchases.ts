import api from "./api"

export type Purchase = {
  id: string
  user_id: string
  title: string
  purchase_date: string
  closed: boolean
  total_amount: number
  items_count: number
  created_at: string
  updated_at: string
}

export type PurchaseItem = {
  id: string
  purchase_id: string
  product_name: string
  firm: string | null
  supplier_article: string | null
  description: string | null
  purchase_price: number
  sale_price: number
  discount_price: number | null
  quantity_oct: number
  quantity_usp: number
  photo_base64: string | null
  is_draft: boolean
  created_at: string
  updated_at: string
}

export type PurchasesListResponse = {
  data: Purchase[]
  count: number
}

export type PurchaseWithItems = Purchase & {
  items: PurchaseItem[]
}

export type PurchaseCreatePayload = {
  title: string
  purchase_date?: string
}

export type PurchaseUpdatePayload = {
  title?: string
  purchase_date?: string
}

export const purchasesApi = {
  listOpen(skip = 0, limit = 100) {
    return api.get<PurchasesListResponse>("/purchases/", {
      params: { skip, limit },
    })
  },

  listClosed(skip = 0, limit = 100) {
    return api.get<PurchasesListResponse>("/purchases/closed", {
      params: { skip, limit },
    })
  },

  listDrafts(skip = 0, limit = 100) {
    return api.get<{ data: PurchaseItem[]; count: number }>("/purchases/drafts", {
      params: { skip, limit },
    })
  },

  getById(id: string) {
    return api.get<PurchaseWithItems>(`/purchases/${id}`)
  },

  create(payload: PurchaseCreatePayload) {
    return api.post<Purchase>("/purchases/", payload)
  },

  update(id: string, payload: PurchaseUpdatePayload) {
    return api.put<Purchase>(`/purchases/${id}`, payload)
  },

  remove(id: string) {
    return api.delete<{ message: string }>(`/purchases/${id}`)
  },

  close(id: string) {
    return api.post<Purchase>(`/purchases/${id}/close`)
  },

  export(id: string, onProgress?: (percent: number) => void) {
    return api.get<Blob>(`/purchases/${id}/export`, {
      responseType: "blob",
      onDownloadProgress: (event) => {
        if (!onProgress || !event.total) return
        onProgress(Math.round((event.loaded / event.total) * 100))
      },
    })
  },
}
