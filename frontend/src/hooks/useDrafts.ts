import { useQuery } from "@tanstack/react-query"

import { useCompleteDraft, useDeleteItem } from "@/hooks/useItems"
import { purchasesApi } from "@/services/purchases"

const DRAFTS_KEY = (skip: number, limit: number) =>
  ["drafts", skip, limit] as const

export function useDrafts(skip = 0, limit = 100) {
  return useQuery({
    queryKey: DRAFTS_KEY(skip, limit),
    queryFn: async () => (await purchasesApi.listDrafts(skip, limit)).data,
  })
}

export function useRemoveDraft() {
  return useDeleteItem()
}

export function useCompleteDraftItem() {
  return useCompleteDraft()
}
