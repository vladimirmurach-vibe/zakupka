import {

  MutationCache,

  QueryCache,

  QueryClient,

  QueryClientProvider,

} from "@tanstack/react-query"

import { StrictMode } from "react"

import ReactDOM from "react-dom/client"



import App from "./App"

import { OpenAPI } from "./client"

import { ThemeProvider } from "./components/theme-provider"

import { Toaster } from "./components/ui/sonner"

import { handleGlobalApiError } from "./lib/api-errors"

import { registerServiceWorker } from "./registerSW"

import "./index.css"

OpenAPI.TOKEN = async () => localStorage.getItem("access_token") ?? ""



const handleQueryError = (error: Error, query: { meta?: { skipGlobalErrorHandler?: boolean } }) => {
  if (query.meta?.skipGlobalErrorHandler) {
    return
  }
  handleGlobalApiError(error)
}



const queryClient = new QueryClient({

  queryCache: new QueryCache({

    onError: handleQueryError,

  }),

  mutationCache: new MutationCache({

    onError: (error, _variables, _context, mutation) => {

      if (mutation.meta?.skipGlobalErrorHandler) {

        return

      }

      handleGlobalApiError(error)

    },

  }),

})



registerServiceWorker()



ReactDOM.createRoot(document.getElementById("root")!).render(

  <StrictMode>

    <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">

      <QueryClientProvider client={queryClient}>

        <App />

        <Toaster richColors closeButton />

      </QueryClientProvider>

    </ThemeProvider>

  </StrictMode>,

)


