import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import { AppLayout } from "@/components/AppLayout"
import { isLoggedIn } from "@/hooks/useAuth"
import AddPositionPage from "@/pages/AddPositionPage"
import DraftsPage from "@/pages/DraftsPage"
import LoginPage from "@/pages/LoginPage"
import PurchaseDetailPage from "@/pages/PurchaseDetailPage"
import PurchaseFormPage from "@/pages/PurchaseFormPage"
import PurchasesPage from "@/pages/PurchasesPage"

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  if (!isLoggedIn()) {
    return <Navigate to="/login" replace />
  }
  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<PurchasesPage />} />
          <Route path="/purchase/new" element={<PurchaseFormPage />} />
          <Route path="/purchase/:id" element={<PurchaseDetailPage />} />
          <Route
            path="/purchase/:id/add-position"
            element={<AddPositionPage />}
          />
          <Route path="/drafts" element={<DraftsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
