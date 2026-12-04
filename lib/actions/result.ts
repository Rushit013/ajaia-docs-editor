import type { ActionErrorCode, ActionResult } from "@/lib/types"

export function failure<T>(code: ActionErrorCode, message: string): ActionResult<T> {
  return { ok: false, error: { code, message } }
}

export function success<T>(data: T): ActionResult<T> {
  return { ok: true, data }
}
