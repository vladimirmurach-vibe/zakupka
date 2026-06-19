import { toast } from "sonner"

const useCustomToast = () => {
  const showSuccessToast = (message: string) => {
    if (!message.trim()) return
    toast.success(message)
  }

  const showErrorToast = (message: string) => {
    if (!message.trim()) return
    toast.error(message)
  }

  return { showSuccessToast, showErrorToast }
}

export default useCustomToast
