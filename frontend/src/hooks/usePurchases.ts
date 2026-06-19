import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { showMutationError, getApiErrorMessage } from "@/lib/api-errors"
import {
  createOptimisticPurchase,
  updateOpenPurchasesList,
} from "@/lib/optimistic"
import {
  type PurchaseCreatePayload,
  type PurchaseUpdatePayload,
  type PurchaseWithItems,
  type PurchasesListResponse,
  purchasesApi,
} from "@/services/purchases"

const OPEN_KEY = (skip: number, limit: number) =>
  ["purchases", "open", skip, limit] as const
const CLOSED_KEY = (skip: number, limit: number) =>
  ["purchases", "closed", skip, limit] as const

export function useOpenPurchases(skip = 0, limit = 100) {
  return useQuery({
    queryKey: OPEN_KEY(skip, limit),
    queryFn: async () => (await purchasesApi.listOpen(skip, limit)).data,
  })
}

export function useClosedPurchases(skip = 0, limit = 100) {
  return useQuery({
    queryKey: CLOSED_KEY(skip, limit),
    queryFn: async () => (await purchasesApi.listClosed(skip, limit)).data,
  })
}

export function usePurchase(id: string | undefined) {
  return useQuery({
    queryKey: ["purchases", id],
    queryFn: async () => (await purchasesApi.getById(id!)).data,
    enabled: Boolean(id),
    retry: false,
    meta: { skipGlobalErrorHandler: true },
  })
}

export function useCreatePurchase() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: (payload: PurchaseCreatePayload) =>
      purchasesApi.create(payload).then((r) => r.data),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ["purchases", "open"] })
      const previous = queryClient.getQueryData<PurchasesListResponse>(
        OPEN_KEY(0, 100),
      )
      const optimistic = createOptimisticPurchase(payload)
      queryClient.setQueryData<PurchasesListResponse>(OPEN_KEY(0, 100), (old) =>
        updateOpenPurchasesList(old, (data) => [optimistic, ...data]),
      )
      return { previous }
    },
    onError: (error, _payload, context) => {
      if (context?.previous) {
        queryClient.setQueryData(OPEN_KEY(0, 100), context.previous)
      }
      showMutationError(
        getApiErrorMessage(error, "Не удалось создать закупку"),
      )
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
    },
  })
}

export function useUpdatePurchase() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: PurchaseUpdatePayload
    }) => purchasesApi.update(id, payload).then((r) => r.data),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: ["purchases", id] })
      const previous = queryClient.getQueryData<PurchaseWithItems>([
        "purchases",
        id,
      ])
      if (previous) {
        queryClient.setQueryData<PurchaseWithItems>(["purchases", id], {
          ...previous,
          ...payload,
        })
      }
      return { previous }
    },
    onError: (_error, { id }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["purchases", id], context.previous)
      }
      showMutationError("Не удалось обновить закупку")
    },
    onSettled: (_, __, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
      queryClient.invalidateQueries({ queryKey: ["purchases", id] })
    },
  })
}

export function useDeletePurchase() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: (id: string) => purchasesApi.remove(id).then((r) => r.data),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["purchases", "open"] })
      const previousOpen = queryClient.getQueryData<PurchasesListResponse>(
        OPEN_KEY(0, 100),
      )
      queryClient.setQueryData<PurchasesListResponse>(OPEN_KEY(0, 100), (old) =>
        updateOpenPurchasesList(old, (data) =>
          data.filter((purchase) => purchase.id !== id),
        ),
      )
      return { previousOpen }
    },
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: ["purchases", id] })
    },
    onError: (error, _id, context) => {
      if (context?.previousOpen) {
        queryClient.setQueryData(OPEN_KEY(0, 100), context.previousOpen)
      }
      showMutationError(
        getApiErrorMessage(error, "Не удалось удалить закупку"),
      )
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["purchases", "open"] })
      queryClient.invalidateQueries({ queryKey: ["purchases", "closed"] })
    },
  })
}

export function useClosePurchase() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalErrorHandler: true },
    mutationFn: (id: string) => purchasesApi.close(id).then((r) => r.data),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["purchases"] })
      const previousOpen = queryClient.getQueryData<PurchasesListResponse>(
        OPEN_KEY(0, 100),
      )
      const previousClosed = queryClient.getQueryData<PurchasesListResponse>(
        CLOSED_KEY(0, 100),
      )
      const previousDetail = queryClient.getQueryData<PurchaseWithItems>([
        "purchases",
        id,
      ])

      const closedPurchase = previousOpen?.data.find(
        (purchase) => purchase.id === id,
      )

      queryClient.setQueryData<PurchasesListResponse>(OPEN_KEY(0, 100), (old) =>
        updateOpenPurchasesList(old, (data) =>
          data.filter((purchase) => purchase.id !== id),
        ),
      )

      if (closedPurchase) {
        queryClient.setQueryData<PurchasesListResponse>(
          CLOSED_KEY(0, 100),
          (old) =>
            updateOpenPurchasesList(old, (data) => [
              { ...closedPurchase, closed: true },
              ...data,
            ]),
        )
      }

      if (previousDetail) {
        queryClient.setQueryData<PurchaseWithItems>(["purchases", id], {
          ...previousDetail,
          closed: true,
        })
      }

      return { previousOpen, previousClosed, previousDetail }
    },
    onError: (_error, id, context) => {
      if (context?.previousOpen) {
        queryClient.setQueryData(OPEN_KEY(0, 100), context.previousOpen)
      }
      if (context?.previousClosed) {
        queryClient.setQueryData(CLOSED_KEY(0, 100), context.previousClosed)
      }
      if (context?.previousDetail) {
        queryClient.setQueryData(["purchases", id], context.previousDetail)
      }
      showMutationError("Не удалось закрыть закупку")
    },
    onSettled: (_, __, id) => {
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
      queryClient.invalidateQueries({ queryKey: ["purchases", id] })
    },
  })
}
