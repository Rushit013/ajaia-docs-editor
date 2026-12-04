import { createClient } from "@supabase/supabase-js"
import { getSchema } from "@tiptap/core"
import { Server } from "@hocuspocus/server"
import { TiptapTransformer } from "@hocuspocus/transformer"
import { createHash } from "node:crypto"
import * as Y from "yjs"
import { prosemirrorJSONToYXmlFragment } from "y-prosemirror"
import { createContentExtensions } from "./extensions"
import type { AccessRole } from "../../lib/types"

type AuthContext = {
  userId: string
  name: string
  role: AccessRole
}

const extensions = createContentExtensions()
const schema = getSchema(extensions)
const lastSnapshot = new Map<string, number>()
const SNAPSHOT_GAP_MS = 3 * 60 * 1000

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for the collaboration server.")
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

function userClient(accessToken: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function authorize(documentName: string, token: string): Promise<AuthContext | null> {
  let parsed: { kind?: string; accessToken?: string; shareToken?: string }
  try {
    parsed = JSON.parse(token) as { kind?: string; accessToken?: string; shareToken?: string }
  } catch {
    return null
  }
  if (parsed.kind === "user" && parsed.accessToken) {
    const client = userClient(parsed.accessToken)
    const { data: claims } = await client.auth.getClaims(parsed.accessToken)
    const userId = claims?.claims?.sub
    if (!userId) return null
    const { data: role } = await client.rpc("document_access", { doc_id: documentName })
    if (role !== "owner" && role !== "editor" && role !== "commenter" && role !== "viewer") return null
    const { data: profile } = await client.from("profiles").select("display_name").eq("id", userId).maybeSingle()
    return {
      userId,
      name: profile?.display_name || "Someone",
      role,
    }
  }
  if (parsed.kind === "link" && parsed.shareToken) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    const client = createClient(url, key, { auth: { persistSession: false } })
    const { data } = await client.rpc("open_shared_document", { raw_token: parsed.shareToken })
    const row = Array.isArray(data) ? data[0] : data
    if (!row || row.document_id !== documentName || !row.role) return null
    return {
      userId: `link:${createHash("sha256").update(parsed.shareToken).digest("hex").slice(0, 12)}`,
      name: "Link guest",
      role: row.role,
    }
  }
  return null
}

function toBytes(value: unknown): Uint8Array | null {
  if (!value) return null
  if (value instanceof Uint8Array) return value
  if (typeof value === "string") {
    const hex = value.startsWith("\\x") ? value.slice(2) : value
    return Uint8Array.from(Buffer.from(hex, value.startsWith("\\x") ? "hex" : "base64"))
  }
  if (typeof value === "object" && value && "data" in value && Array.isArray((value as { data: number[] }).data)) {
    return Uint8Array.from((value as { data: number[] }).data)
  }
  return null
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null"
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`
  const record = value as Record<string, unknown>
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`
}

function documentJsonHash(json: unknown) {
  return createHash("sha256").update(stableStringify(json)).digest("hex")
}

async function seedFromJson(document: Y.Doc, json: unknown) {
  const fragment = document.getXmlFragment("default")
  if (fragment.length > 0 || !json) return
  document.transact(() => {
    prosemirrorJSONToYXmlFragment(schema, json, fragment)
  })
}

async function maybeSnapshot(documentName: string, document: Y.Doc, userId: string | null) {
  const previous = lastSnapshot.get(documentName) ?? 0
  if (Date.now() - previous < SNAPSHOT_GAP_MS) return
  const json = TiptapTransformer.extensions(extensions).fromYdoc(document, "default")
  const hash = documentJsonHash(json)
  const db = admin()
  const { data: current } = await db.from("documents").select("content_hash").eq("id", documentName).maybeSingle()
  if (current?.content_hash === hash) return
  const { data: latest } = await db
    .from("document_versions")
    .select("version_number")
    .eq("document_id", documentName)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle()
  const versionNumber = (latest?.version_number ?? 0) + 1
  await db.from("document_versions").insert({
    document_id: documentName,
    version_number: versionNumber,
    snapshot: json,
    yjs_state: Buffer.from(Y.encodeStateAsUpdate(document)),
    created_by: userId && !userId.startsWith("link:") ? userId : null,
    label: null,
  })
  await db.from("documents").update({ content_hash: hash }).eq("id", documentName)
  lastSnapshot.set(documentName, Date.now())
}

export function createCollaborationServer() {
  return new Server({
    debounce: 2000,
    maxDebounce: 10000,
    async onAuthenticate({ token, documentName, connectionConfig }) {
      const auth = await authorize(documentName, token)
      if (!auth) throw new Error("You do not have access to this document.")
      if (auth.role === "viewer" || auth.role === "commenter") connectionConfig.readOnly = true
      return auth
    },
    async onLoadDocument({ document, documentName }) {
      const db = admin()
      const { data } = await db
        .from("documents")
        .select("yjs_state, content, content_hash")
        .eq("id", documentName)
        .maybeSingle()
      const bytes = toBytes(data?.yjs_state)
      const storedHash = typeof data?.content_hash === "string" ? data.content_hash : null
      const contentIsNewer = storedHash !== null && storedHash !== documentJsonHash(data?.content)
      if (bytes && !contentIsNewer) {
        Y.applyUpdate(document, bytes)
        return
      }
      await seedFromJson(document, data?.content)
    },
    async onStoreDocument({ document, documentName, lastContext }) {
      const db = admin()
      const state = Y.encodeStateAsUpdate(document)
      const json = TiptapTransformer.extensions(extensions).fromYdoc(document, "default")
      const hash = documentJsonHash(json)
      const actor = (lastContext as AuthContext | undefined)?.userId
      const { error } = await db
        .from("documents")
        .update({
          yjs_state: Buffer.from(state),
          content: json,
          content_hash: hash,
        })
        .eq("id", documentName)
      if (error) {
        console.error(JSON.stringify({ action: "onStoreDocument", documentName, message: error.message }))
        return
      }
      await maybeSnapshot(documentName, document, actor ?? null)
      document.broadcastStateless("stored")
    },
    async onDisconnect({ documentName, document, clientsCount }) {
      if (clientsCount > 0) return
      lastSnapshot.set(documentName, 0)
      await maybeSnapshot(documentName, document, null)
    },
    async onRequest({ request, response, instance }) {
      if (request.method !== "POST" || request.url !== "/restore") return
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(Buffer.from(chunk))
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        documentId?: string
        versionId?: string
      }
      const header = request.headers.authorization ?? ""
      const accessToken = header.startsWith("Bearer ") ? header.slice(7) : ""
      const auth = await authorize(body.documentId ?? "", JSON.stringify({ kind: "user", accessToken }))
      if (!auth || (auth.role !== "owner" && auth.role !== "editor")) {
        response.statusCode = 403
        response.end("You cannot restore versions.")
        return Promise.reject()
      }
      const db = admin()
      const { data: version } = await db
        .from("document_versions")
        .select("snapshot")
        .eq("id", body.versionId ?? "")
        .eq("document_id", body.documentId ?? "")
        .maybeSingle()
      if (!version?.snapshot) {
        response.statusCode = 404
        response.end("That version was not found.")
        return Promise.reject()
      }
      const direct = await instance.openDirectConnection(body.documentId!, auth)
      await direct.transact((document) => {
        const fragment = document.getXmlFragment("default")
        fragment.delete(0, fragment.length)
        prosemirrorJSONToYXmlFragment(schema, version.snapshot, fragment)
      })
      await direct.disconnect()
      lastSnapshot.set(body.documentId!, 0)
      response.statusCode = 200
      response.end("ok")
      return Promise.reject()
    },
  })
}

export async function startCollaborationServer() {
  const port = Number(process.env.COLLAB_PORT ?? 1234)
  const server = createCollaborationServer()
  await server.listen(port)
  console.log(`Collaboration server on ${port}`)
}

const entry = process.argv[1] ?? ""
if (entry.endsWith("index.ts") || entry.endsWith("index.js")) {
  startCollaborationServer().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
