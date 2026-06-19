import axios, { type AxiosError } from "axios"
import axiosRetry from "axios-retry"

import { handleGlobalApiError } from "@/lib/api-errors"
import { normalizeRecognizeResult } from "@/lib/recognize"

export const api = axios.create({  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token")
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

axiosRetry(api, {
  retries: 3,
  retryDelay: (retryCount) => {
    const delays = [1000, 2000, 4000]
    return delays[retryCount - 1] ?? 4000
  },
  retryCondition: (error: AxiosError) => {
    const code = error.code
    if (code === "ECONNABORTED" || code === "ETIMEDOUT") {
      return true
    }
    if (!error.response) {
      return true
    }
    return error.response.status >= 500
  },
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const skipGlobalHandler = (
      error.config as { skipGlobalErrorHandler?: boolean } | undefined
    )?.skipGlobalErrorHandler

    if (!skipGlobalHandler) {
      handleGlobalApiError(error)
    }
    return Promise.reject(error)
  },
)

export type RecognizeResult = {
  product_name: string
  firm: string
  article: string
  price: string
  quantity_oct: string
  quantity_usp: string
}

export async function recognizeText(text: string): Promise<RecognizeResult> {
  const { data } = await api.post<Record<string, unknown>>("/recognize", { text })
  console.log("[recognize] ответ DeepSeek (через /api/recognize):", data)
  const result = normalizeRecognizeResult(data, text)
  console.log("[recognize] поля после разбора:", {
    product_name: result.product_name,
    firm: result.firm,
    article: result.article,
    price: result.price,
    quantity_oct: result.quantity_oct,
    quantity_usp: result.quantity_usp,
  })
  return result
}

export async function recognizeImage(imageBase64: string): Promise<RecognizeResult> {
  const { data } = await api.post<RecognizeResult>("/recognize-image", {
    image_base64: imageBase64,
  })
  return normalizeRecognizeResult(data)
}

export async function recognizeAudio(blob: Blob): Promise<RecognizeResult> {
  const formData = new FormData()
  const extension = blob.type.includes("mp4") ? "mp4" : "webm"
  formData.append("audio", blob, `voice.${extension}`)
  const { data } = await api.post<RecognizeResult>("/recognize-audio", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  })
  return normalizeRecognizeResult(data)
}
export default api
