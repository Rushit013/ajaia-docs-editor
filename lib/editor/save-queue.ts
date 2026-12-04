import type { SaveStatus, TipTapDoc } from "@/lib/types"

export type SaveSnapshot = {
  title: string
  content: TipTapDoc
}

export type SaveOutcome =
  | { ok: true; contentVersion: number }
  | { ok: false; code: string }

type FreshDocument = {
  title: string
  content: TipTapDoc
  contentVersion: number
}

export function createSaveQueue(options: {
  initialVersion: number
  debounceMs?: number
  save: (input: SaveSnapshot & { baseVersion: number }) => Promise<SaveOutcome>
  resolveConflict: () => Promise<FreshDocument | null>
  onStatus: (status: SaveStatus) => void
  onVersion: (version: number) => void
  onReplace: (document: FreshDocument) => void
}) {
  const debounceMs = options.debounceMs ?? 1000
  let version = options.initialVersion
  let inFlight = false
  let queued = false
  let conflictRetries = 0
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let latest: SaveSnapshot | null = null

  async function run() {
    if (!latest) return
    if (inFlight) {
      queued = true
      return
    }

    const sentGeneration = generation
    const snapshot = latest
    inFlight = true
    queued = false
    options.onStatus("saving")

    let result: SaveOutcome
    try {
      result = await options.save({ ...snapshot, baseVersion: version })
    } catch {
      inFlight = false
      options.onStatus("error")
      return
    }

    inFlight = false

    if (result.ok) {
      version = result.contentVersion
      conflictRetries = 0
      options.onVersion(version)
      if (generation !== sentGeneration) queued = true
      if (queued) {
        await run()
        return
      }
      options.onStatus("saved")
      return
    }

    if (result.code === "CONFLICT") {
      const shouldRetry = queued && conflictRetries < 1
      const fresh = await options.resolveConflict()
      if (!fresh) {
        options.onStatus("error")
        return
      }
      version = fresh.contentVersion
      options.onVersion(version)
      if (shouldRetry) {
        conflictRetries += 1
        await run()
        return
      }
      if (!queued && generation === sentGeneration) {
        latest = { title: fresh.title, content: fresh.content }
        options.onReplace(fresh)
        options.onStatus("saved")
        return
      }
      if (queued || generation !== sentGeneration) {
        await run()
        return
      }
    }

    options.onStatus("error")
  }

  return {
    markDirty(snapshot: SaveSnapshot) {
      latest = snapshot
      generation += 1
      options.onStatus("dirty")
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        void run()
      }, debounceMs)
    },
    async flushNow() {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      await run()
    },
  }
}
