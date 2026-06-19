import { ArrowLeft } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"

import { Camera } from "@/components/Camera"
import { CameraScanner, type ScanResult } from "@/components/CameraScanner"
import { VoiceInput } from "@/components/VoiceInput"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import useCustomToast from "@/hooks/useCustomToast"
import { useDrafts } from "@/hooks/useDrafts"
import { useCreateItem, useUpdateItem } from "@/hooks/useItems"
import { getApiErrorMessage } from "@/lib/api-errors"
import {
  clearPositionForm,
  loadPositionForm,
  savePositionForm,
  type PositionFormState,
} from "@/lib/position-form-storage"
import { scanResultToFormPatch } from "@/lib/recognize"
import { recognizeImage } from "@/services/api"
import type { PurchaseItemCreatePayload } from "@/services/items"

const emptyForm: PositionFormState = {
  product_name: "",
  firm: "",
  supplier_article: "",
  description: "",
  purchase_price: "",
  sale_price: "",
  discount_price: "",
  quantity_oct: "",
  quantity_usp: "",
}

function parseOptionalNumber(value: string): number | null {
  if (!value.trim()) return null
  const num = Number.parseFloat(value)
  return Number.isFinite(num) ? num : null
}

function itemToForm(item: {
  product_name: string
  firm: string | null
  supplier_article: string | null
  description: string | null
  purchase_price: number
  sale_price: number
  discount_price: number | null
  quantity_oct: number
  quantity_usp: number
}): PositionFormState {
  return {
    product_name: item.product_name,
    firm: item.firm ?? "",
    supplier_article: item.supplier_article ?? "",
    description: item.description ?? "",
    purchase_price: String(item.purchase_price ?? ""),
    sale_price: String(item.sale_price ?? ""),
    discount_price:
      item.discount_price != null ? String(item.discount_price) : "",
    quantity_oct:
      item.quantity_oct > 0 ? String(item.quantity_oct) : "",
    quantity_usp:
      item.quantity_usp > 0 ? String(item.quantity_usp) : "",
  }
}

function formToPayload(
  form: PositionFormState,
  photo: string | null,
  isDraft: boolean,
): PurchaseItemCreatePayload {
  return {
    product_name: form.product_name.trim(),
    firm: form.firm.trim() || null,
    supplier_article: form.supplier_article.trim() || null,
    description: form.description.trim() || null,
    purchase_price: Number.parseFloat(form.purchase_price) || 0,
    sale_price: Number.parseFloat(form.sale_price) || 0,
    discount_price: parseOptionalNumber(form.discount_price),
    quantity_oct: Number.parseFloat(form.quantity_oct) || 0,
    quantity_usp: Number.parseFloat(form.quantity_usp) || 0,
    photo_base64: photo,
    is_draft: isDraft,
  }
}

export default function AddPositionPage() {
  const { id: purchaseId } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const itemId = searchParams.get("itemId")
  const navigate = useNavigate()
  const createItem = useCreateItem()
  const updateItem = useUpdateItem()
  const { data: draftsData } = useDrafts()
  const { showErrorToast, showSuccessToast } = useCustomToast()

  const restoredRef = useRef(false)
  const [form, setForm] = useState<PositionFormState>(emptyForm)
  const [photo, setPhoto] = useState<string | null>(null)
  const [showScanner, setShowScanner] = useState(false)
  const [isRecognizingPhoto, setIsRecognizingPhoto] = useState(false)
  const isEdit = Boolean(itemId)

  useEffect(() => {
    if (!purchaseId || restoredRef.current || isEdit) return
    const saved = loadPositionForm(purchaseId)
    if (saved) {
      setForm(saved.form)
      if (saved.photo) {
        setPhoto(saved.photo)
      }
    }
    restoredRef.current = true
  }, [purchaseId, isEdit])

  useEffect(() => {
    if (!itemId || !draftsData?.data) return
    const draft = draftsData.data.find((item) => item.id === itemId)
    if (draft) {
      setForm(itemToForm(draft))
      setPhoto(draft.photo_base64)
    }
  }, [itemId, draftsData])

  useEffect(() => {
    if (!purchaseId || isEdit) return
    savePositionForm(purchaseId, form, photo)
  }, [purchaseId, form, photo, isEdit])

  const fillForm = useCallback((data: ScanResult) => {
    const patch = scanResultToFormPatch(data)
    console.log("[fillForm] поля формы:", {
      product_name: patch.product_name,
      firm: patch.firm,
      supplier_article: patch.supplier_article,
      purchase_price: patch.purchase_price,
      quantity_oct: patch.quantity_oct,
      quantity_usp: patch.quantity_usp,
    })
    setForm((prev) => ({
      ...prev,
      product_name: patch.product_name || prev.product_name,
      firm: patch.firm || prev.firm,
      supplier_article:
        patch.supplier_article !== ""
          ? String(patch.supplier_article)
          : prev.supplier_article,
      purchase_price: patch.purchase_price || prev.purchase_price,
      quantity_oct: patch.quantity_oct || prev.quantity_oct,
      quantity_usp: patch.quantity_usp || prev.quantity_usp,
    }))
    showSuccessToast("Поля заполнены")
  }, [showSuccessToast])

  const handlePhotoCapture = async (imageBase64: string) => {
    setPhoto(imageBase64)
    if (purchaseId) {
      savePositionForm(purchaseId, form, imageBase64)
    }

    setIsRecognizingPhoto(true)
    try {
      const result = await recognizeImage(imageBase64)
      fillForm(result)
    } catch (error) {
      showErrorToast(
        getApiErrorMessage(
          error,
          "Не удалось распознать бирку. Фото сохранено — заполните поля вручную.",
        ),
      )
    } finally {
      setIsRecognizingPhoto(false)
    }
  }

  const updateField = (field: keyof PositionFormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (isDraft: boolean) => {
    if (!purchaseId) return
    if (!form.product_name.trim() && !photo) {
      showErrorToast("Добавьте фото или укажите название товара")
      return
    }

    const payload = formToPayload(form, photo, isDraft)

    try {
      if (isEdit && itemId) {
        await updateItem.mutateAsync({
          itemId,
          purchaseId,
          payload,
        })
        showSuccessToast(isDraft ? "Черновик обновлён" : "Позиция обновлена")
      } else {
        await createItem.mutateAsync({ purchaseId, payload })
        showSuccessToast(isDraft ? "Сохранено в черновики" : "Позиция добавлена")
        clearPositionForm(purchaseId)
      }
      navigate(isDraft ? "/drafts" : `/purchase/${purchaseId}`)
    } catch {
      // Ошибка обработана в хуке
    }
  }

  const backLink = isEdit ? "/drafts" : `/purchase/${purchaseId}`

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2 mb-2">
          <Link to={backLink}>
            <ArrowLeft />
            Назад
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">
          {isEdit ? "Редактирование позиции" : "Новая позиция"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Сфотографируйте товар, распознайте бирку или продиктуйте данные
        </p>
      </div>

      {isRecognizingPhoto && (
        <p className="text-sm text-amber-500">Распознавание фото на сервере...</p>
      )}

      {!showScanner && (
        <Camera
          photoPreview={photo}
          onPhotoCapture={handlePhotoCapture}
          onPhotoRemove={() => setPhoto(null)}
        />
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => setShowScanner((v) => !v)}
        >
          {showScanner ? "Скрыть сканер" : "Распознать бирку"}
        </Button>
        <VoiceInput onRecognize={fillForm} />
      </div>

      {showScanner && <CameraScanner onScanComplete={fillForm} />}

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          handleSubmit(false)
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="product_name">Название товара</Label>
          <Input
            id="product_name"
            value={form.product_name}
            onChange={(e) => updateField("product_name", e.target.value)}
            placeholder="Название"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="firm">Фирма / Бренд</Label>
          <Input
            id="firm"
            value={form.firm}
            onChange={(e) => updateField("firm", e.target.value)}
            placeholder="Необязательно"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="supplier_article">Артикул поставщика</Label>
          <Input
            id="supplier_article"
            value={form.supplier_article}
            onChange={(e) => updateField("supplier_article", e.target.value)}
            placeholder="Необязательно"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Описание</Label>
          <textarea
            id="description"
            value={form.description}
            onChange={(e) => updateField("description", e.target.value)}
            placeholder="Необязательно"
            rows={2}
            className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[72px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="purchase_price">Закупочная цена</Label>
            <Input
              id="purchase_price"
              type="number"
              step="0.01"
              min="0"
              value={form.purchase_price}
              onChange={(e) => updateField("purchase_price", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sale_price">Цена продажи</Label>
            <Input
              id="sale_price"
              type="number"
              step="0.01"
              min="0"
              value={form.sale_price}
              onChange={(e) => updateField("sale_price", e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="discount_price">Цена со скидкой (распродажа)</Label>
          <Input
            id="discount_price"
            type="number"
            step="0.01"
            min="0"
            value={form.discount_price}
            onChange={(e) => updateField("discount_price", e.target.value)}
            placeholder="Необязательно"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="quantity_oct">Кол-во на Октябрьский</Label>
            <Input
              id="quantity_oct"
              type="number"
              step="0.01"
              min="0"
              value={form.quantity_oct}
              onChange={(e) => updateField("quantity_oct", e.target.value)}
              placeholder="—"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="quantity_usp">Кол-во на Успенский</Label>
            <Input
              id="quantity_usp"
              type="number"
              step="0.01"
              min="0"
              value={form.quantity_usp}
              onChange={(e) => updateField("quantity_usp", e.target.value)}
              placeholder="—"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={createItem.isPending || updateItem.isPending || isRecognizingPhoto}
          >
            {createItem.isPending || updateItem.isPending
              ? "Сохранение..."
              : "Сохранить"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={createItem.isPending || updateItem.isPending || isRecognizingPhoto}
            onClick={() => handleSubmit(true)}
          >
            Сохранить как черновик
          </Button>
        </div>
      </form>
    </div>
  )
}
