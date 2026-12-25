// OpenCode 插件「详细检查点」：压缩对话时按 prompt.js 的八节写一份详细的中文检查点，换掉自带那份从简的。没有界面。
//
//   prompt.js          要写什么、怎样算写完整
//   recent.js          最近的对话原样留多少（设置 keepTokens，默认 4 万 token）
//   memory-anchors.js  让对话前面的内容每次请求都一字不变，本地模型就只读新加的部分
//
// 检查点直接接在当前对话后面写，模型看得到完整对话（包括工具输出），已经读过的不用重读。
// 写不完整或出错时不设 event.result，OpenCode 照常用自带的压缩，不会卡住。

import { createMemoryAnchors } from "./memory-anchors.js"
import { CHECKPOINT_PROMPT, cleanCheckpoint, missingSections } from "./prompt.js"
import { DEFAULT_KEEP_TOKENS, keepFrom } from "./recent.js"

const log = (message) => console.info(`[checkpoint] ${message}`)

export default {
  id: "checkpoint",
  setup: async (ctx) => {
    const anchors = createMemoryAnchors(ctx.storage)
    const keepTokens = ctx.options.keepTokens ?? DEFAULT_KEEP_TOKENS

    // 正常对话、压缩、session.generate 三种请求的开头要一样，才接得上模型已经读过的内容
    await ctx.session.hook("context", (event) => anchors.anchor(event))
    await ctx.session.hook("generate", (event) => anchors.replay(event))
    await ctx.session.hook("compaction", async (event) => {
      const keepID = keepFrom(event.messages, keepTokens)
      await anchors.replay(event)
      if (event.result) return
      const started = Date.now()
      try {
        const reply = await ctx.session.generate({ sessionID: event.sessionID, prompt: CHECKPOINT_PROMPT })
        const summary = cleanCheckpoint(reply.text)
        const missing = missingSections(summary)
        if (missing.length > 0) return log(`没写完整（缺 ${missing.join("、")}），改用自带的压缩`)
        event.result = { summary, metadata: keepID && { keepID } }
        const { input, cache } = reply.tokens
        log(`写好了：${summary.length} 字，${Math.round((Date.now() - started) / 1000)} 秒，沿用 ${cache.read} token，新读 ${input} token`)
      } catch (error) {
        log(`出错，改用自带的压缩：${error}`)
      }
    })

    return anchors.forgetDeletedSessions(ctx.event)
  },
}
