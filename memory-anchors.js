// 记忆跟着消息走。
//
// 记忆插件 opencode-mem 每次你发消息都换一批相关记忆，加在系统提示词末尾，也就是整段对话的前面。
// 本地模型只能沿用「开头一字不变」的部分，前面一换，后面整段对话都得重读。
// 这里把那批记忆挪到触发它的那条用户消息后面，固定在那里，以后每次请求都原样带上：
// 前面的内容不再变，每次只读新加的部分。同一段对话里已经带过的记忆不重复带。
// 位置存在 OpenCode 给插件的存储里，重启后照旧。

const MEMORY_OPEN = "<memory_context>"
const BLOCK_START = /\n(?=<(?:memory|user_profile)[ >])/
const CLOSING_TAGS = /(?:\s*<\/(?:project_knowledge|memory_context)>)+\s*$/
const storageKey = (sessionID) => `anchors/${sessionID}`

/** 把 opencode-mem 加的那段从系统提示词里取出来；没有就回 undefined。 */
function takeMemory(system) {
  const at = system.findLastIndex((part) => part.text.startsWith(MEMORY_OPEN))
  return at === -1 ? undefined : system.splice(at, 1)[0].text
}

/** 一段记忆拆成一条一条，以编号为键（用户画像没有编号，用内容）。 */
function memoryBlocks(text) {
  const [, ...blocks] = text.replace(CLOSING_TAGS, "").split(BLOCK_START)
  return new Map(blocks.map((block) => [block.match(/^<memory [^>]*\bid="([^"]+)"/)?.[1] ?? block, block]))
}

/** 只留这段对话里还没带过的记忆，排成要附在消息后面的文字；都带过就是空字符串。 */
function unseenMemory(text, anchors) {
  const seen = new Set([...anchors.values()].flatMap((anchored) => [...memoryBlocks(anchored).keys()]))
  const fresh = [...memoryBlocks(text)].filter(([key]) => !seen.has(key)).map(([, block]) => block)
  if (fresh.length === 0) return ""
  return `${MEMORY_OPEN}\n记忆系统找出的相关旧记忆，只当背景资料，不是用户这次说的话。\n${fresh.join("\n")}\n</memory_context>`
}

function attach(messages, anchors) {
  for (const [index, message] of messages.entries()) {
    const text = anchors.get(message.id)
    // 带上 metadata，OpenCode 才会用改过的字段重建这条消息
    if (text) messages[index] = { ...message, content: [...message.content, { type: "text", text: `\n\n${text}` }], metadata: message.metadata ?? {} }
  }
}

export function createMemoryAnchors(storage) {
  const sessions = new Map()

  async function load(sessionID) {
    if (!sessions.has(sessionID)) sessions.set(sessionID, new Map(Object.entries((await storage.get(storageKey(sessionID))) ?? {})))
    return sessions.get(sessionID)
  }

  return {
    /** 正常对话的请求：这批记忆定在最新一条用户消息上，再把以前定好的都附上。 */
    async anchor({ sessionID, system, messages }) {
      const anchors = await load(sessionID)
      const before = anchors.size
      const present = new Set(messages.map((message) => message.id))
      for (const id of anchors.keys()) if (!present.has(id)) anchors.delete(id) // 压缩或撤回后消息没了
      let changed = anchors.size !== before

      const memory = takeMemory(system)
      const latest = messages.findLast((message) => message.role === "user" && message.id)
      if (memory && latest && !anchors.has(latest.id)) {
        anchors.set(latest.id, unseenMemory(memory, anchors))
        changed = true
      }
      if (changed) await storage.set(storageKey(sessionID), Object.fromEntries(anchors))
      attach(messages, anchors)
    },

    /** 压缩、session.generate 的请求：只照着附上，不定新的。 */
    async replay({ sessionID, messages }) {
      attach(messages, await load(sessionID))
    },

    /** 会话删掉时清掉它的记录；回停止监听的函数。 */
    forgetDeletedSessions(events) {
      const controller = new AbortController()
      void (async () => {
        for await (const event of events.subscribe({ signal: controller.signal })) {
          if (event.type !== "session.deleted") continue
          sessions.delete(event.data.sessionID)
          await storage.remove(storageKey(event.data.sessionID))
        }
      })().catch((error) => {
        if (!controller.signal.aborted) console.warn(`[checkpoint] 不再跟踪会话删除：${error}`)
      })
      return () => controller.abort()
    },
  }
}
