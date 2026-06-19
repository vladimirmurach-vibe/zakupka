import { useMutation, useQueryClient } from "@tanstack/react-query"

import { showMutationError } from "@/lib/api-errors"
import {
  appendItemToPurchase,
  createOptimisticItem,
  removeItemFromPurchase,
} from "@/lib/optimistic"
import {
  type PurchaseItemCreatePayload,
  type PurchaseItemUpdatePayload,
  itemsApi,
} from "@/services/items"
import type {
  PurchaseItem,
  PurchaseWithItems,
} from "@/services/purchases"

type DraftsList = { data: PurchaseItem[]; count: number }

const DRAFTS_KEY = ["drafts", 0, 100] as const

export function useCreateItem() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: ({
      purchaseId,
      payload,
    }: {
      purchaseId: string
      payload: PurchaseItemCreatePayload
    }) => itemsApi.create(purchaseId, payload).then((r) => r.data),
    onMutate: async ({ purchaseId, payload }) => {
      await queryClient.cancelQueries({ queryKey: ["purchases", purchaseId] })
      await queryClient.cancelQueries({ queryKey: ["drafts"] })

      const previousPurchase = queryClient.getQueryData<PurchaseWithItems>([
        "purchases",
        purchaseId,
      ])
      const previousDrafts = queryClient.getQueryData<DraftsList>(DRAFTS_KEY)
      const optimisticItem = createOptimisticItem(purchaseId, payload)

      if (previousPurchase && !payload.is_draft) {
        queryClient.setQueryData<PurchaseWithItems>(
          ["purchases", purchaseId],
          appendItemToPurchase(previousPurchase, optimisticItem),
        )
      }

      if (payload.is_draft) {
        queryClient.setQueryData<DraftsList>(DRAFTS_KEY, (old) => ({
          data: [optimisticItem, ...(old?.data ?? [])],
          count: (old?.count ?? 0) + 1,
        }))
      }

      return { previousPurchase, previousDrafts, optimisticItem }
    },
    onError: (_error, { purchaseId }, context) => {
      if (context?.previousPurchase) {
        queryClient.setQueryData(
          ["purchases", purchaseId],
          context.previousPurchase,
        )
      }
      if (context?.previousDrafts) {
        queryClient.setQueryData(DRAFTS_KEY, context.previousDrafts)
      }
      showMutationError("Не удалось сохранить позицию")
    },
    onSettled: (item) => {
      if (item) {
        queryClient.invalidateQueries({
          queryKey: ["purchases", item.purchase_id],
        })
      }
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
      queryClient.invalidateQueries({ queryKey: ["drafts"] })
    },
  })
}

export function useUpdateItem() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: ({
      itemId,
      payload,
    }: {
      itemId: string
      payload: PurchaseItemUpdatePayload
      purchaseId: string
    }) => itemsApi.update(itemId, payload).then((r) => r.data),
    onMutate: async ({ itemId, payload, purchaseId }) => {
      await queryClient.cancelQueries({ queryKey: ["purchases", purchaseId] })
      await queryClient.cancelQueries({ queryKey: ["drafts"] })

      const previousPurchase = queryClient.getQueryData<PurchaseWithItems>([
        "purchases",
        purchaseId,
      ])
      const previousDrafts = queryClient.getQueryData<DraftsList>(DRAFTS_KEY)

      if (previousPurchase) {
        queryClient.setQueryData<PurchaseWithItems>(
          ["purchases", purchaseId],
          {
            ...previousPurchase,
            items: previousPurchase.items.map((item) =>
              item.id === itemId ? { ...item, ...payload } : item,
            ),
          },
        )
      }

      if (previousDrafts) {
        queryClient.setQueryData<DraftsList>(DRAFTS_KEY, {
          ...previousDrafts,
          data: previousDrafts.data.map((item) =>
            item.id === itemId ? { ...item, ...payload } : item,
          ),
        })
      }

      return { previousPurchase, previousDrafts }
    },
    onError: (_error, { purchaseId }, context) => {
      if (context?.previousPurchase) {
        queryClient.setQueryData(
          ["purchases", purchaseId],
          context.previousPurchase,
        )
      }
      if (context?.previousDrafts) {
        queryClient.setQueryData(DRAFTS_KEY, context.previousDrafts)
      }
      showMutationError("Не удалось обновить позицию")
    },
    onSettled: (_, __, { purchaseId }) => {
      queryClient.invalidateQueries({ queryKey: ["purchases", purchaseId] })
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
      queryClient.invalidateQueries({ queryKey: ["drafts"] })
    },
  })
}

export function useDeleteItem() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: ({
      itemId,
    }: {
      itemId: string
      purchaseId: string
    }) => itemsApi.remove(itemId).then((r) => r.data),
    onMutate: async ({ itemId, purchaseId }) => {
      await queryClient.cancelQueries({ queryKey: ["purchases", purchaseId] })
      await queryClient.cancelQueries({ queryKey: ["drafts"] })

      const previousPurchase = queryClient.getQueryData<PurchaseWithItems>([
        "purchases",
        purchaseId,
      ])
      const previousDrafts = queryClient.getQueryData<DraftsList>(DRAFTS_KEY)

      if (previousPurchase) {
        queryClient.setQueryData<PurchaseWithItems>(
          ["purchases", purchaseId],
          removeItemFromPurchase(previousPurchase, itemId),
        )
      }

      if (previousDrafts) {
        queryClient.setQueryData<DraftsList>(DRAFTS_KEY, {
          data: previousDrafts.data.filter((item) => item.id !== itemId),
          count: Math.max(0, previousDrafts.count - 1),
        })
      }

      return { previousPurchase, previousDrafts }
    },
    onError: (_error, { purchaseId }, context) => {
      if (context?.previousPurchase) {
        queryClient.setQueryData(
          ["purchases", purchaseId],
          context.previousPurchase,
        )
      }
      if (context?.previousDrafts) {
        queryClient.setQueryData(DRAFTS_KEY, context.previousDrafts)
      }
      showMutationError("Не удалось удалить позицию")
    },
    onSettled: (_, __, { purchaseId }) => {
      queryClient.invalidateQueries({ queryKey: ["purchases", purchaseId] })
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
      queryClient.invalidateQueries({ queryKey: ["drafts"] })
    },
  })
}

export function useCompleteDraft() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: ({
      itemId,
    }: {
      itemId: string
      purchaseId: string
    }) => itemsApi.completeDraft(itemId).then((r) => r.data),
    onMutate: async ({ itemId, purchaseId }) => {
      await queryClient.cancelQueries({ queryKey: ["drafts"] })
      await queryClient.cancelQueries({ queryKey: ["purchases", purchaseId] })

      const previousDrafts = queryClient.getQueryData<DraftsList>(DRAFTS_KEY)
      const previousPurchase = queryClient.getQueryData<PurchaseWithItems>([
        "purchases",
        purchaseId,
      ])

      const draft = previousDrafts?.data.find((item) => item.id === itemId)
      if (previousDrafts) {
        queryClient.setQueryData<DraftsList>(DRAFTS_KEY, {
          data: previousDrafts.data.filter((item) => item.id !== itemId),
          count: Math.max(0, previousDrafts.count - 1),
        })
      }

      if (previousPurchase && draft) {
        const completed = { ...draft, is_draft: false }
        queryClient.setQueryData<PurchaseWithItems>(
          ["purchases", purchaseId],
          appendItemToPurchase(previousPurchase, completed),
        )
      }

      return { previousDrafts, previousPurchase }
    },
    onError: (_error, { purchaseId }, context) => {
      if (context?.previousDrafts) {
        queryClient.setQueryData(DRAFTS_KEY, context.previousDrafts)
      }
      if (context?.previousPurchase) {
        queryClient.setQueryData(
          ["purchases", purchaseId],
          context.previousPurchase,
        )
      }
      showMutationError("Не удалось завершить черновик")
    },
    onSettled: (_, __, { purchaseId }) => {
      queryClient.invalidateQueries({ queryKey: ["purchases", purchaseId] })
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
      queryClient.invalidateQueries({ queryKey: ["drafts"] })
    },
  })
}
