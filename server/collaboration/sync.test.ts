import { afterAll, describe, expect, it } from "vitest"
import { Server } from "@hocuspocus/server"
import { HocuspocusProvider } from "@hocuspocus/provider"
import * as Y from "yjs"

const PORT = 4123

describe("two collaborative clients", () => {
  const server = new Server({
    port: PORT,
    async onAuthenticate() {
      return { user: { id: "test" } }
    },
  })

  afterAll(async () => {
    await server.destroy()
  })

  it("keeps both inserts when two clients type", async () => {
    await server.listen()
    const firstDoc = new Y.Doc()
    const secondDoc = new Y.Doc()
    const first = new HocuspocusProvider({
      url: `ws://127.0.0.1:${PORT}`,
      name: "room-a",
      document: firstDoc,
      token: "test",
    })
    const second = new HocuspocusProvider({
      url: `ws://127.0.0.1:${PORT}`,
      name: "room-a",
      document: secondDoc,
      token: "test",
    })

    await Promise.all([
      new Promise((resolve) => first.on("synced", resolve)),
      new Promise((resolve) => second.on("synced", resolve)),
    ])

    firstDoc.getText("body").insert(0, "A")
    secondDoc.getText("body").insert(0, "B")
    await new Promise((resolve) => setTimeout(resolve, 300))

    expect(firstDoc.getText("body").toString()).toContain("A")
    expect(firstDoc.getText("body").toString()).toContain("B")
    expect(secondDoc.getText("body").toString()).toContain("A")
    expect(secondDoc.getText("body").toString()).toContain("B")

    first.destroy()
    second.destroy()
  })
})
