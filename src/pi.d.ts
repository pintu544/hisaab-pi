interface PiPayment { identifier: string; amount: number; memo: string; metadata: Record<string, unknown> }
interface PiAuth { user: { uid: string; username: string }; accessToken: string }
interface PiSdk {
  init(options: { version: string; sandbox: boolean }): void
  authenticate(scopes: string[], onIncompletePayment: (payment: PiPayment) => void): Promise<PiAuth>
  createPayment(payment: { amount: number; memo: string; metadata: Record<string, unknown> }, callbacks: {
    onReadyForServerApproval: (id: string) => void | Promise<void>
    onReadyForServerCompletion: (id: string, txid: string) => void | Promise<void>
    onCancel: (id: string) => void
    onError: (error: Error) => void
  }): void
}
interface Window { Pi?: PiSdk }
interface ImportMetaEnv { readonly VITE_PI_SANDBOX?: string }
interface ImportMeta { readonly env: ImportMetaEnv }
