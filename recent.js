// 检查点旁边原样留下的最近对话，从哪一条开始。
//
// OpenCode 自动压缩时提前在后台写检查点，那时不看 compaction.keep.tokens，只留开始写之后的一小段。
// 这里自己按 token 数从后往前数，定好起点交给 OpenCode，后台、前台、手动压缩就都一样了。

export const DEFAULT_KEEP_TOKENS = 40_000

const CHECKPOINT_OPEN = "<conversation-checkpoint>"
const TOOL_RESULT_CHARS = 1250 // OpenCode 留工具输出时只留前 1250 字

/** 往多了估：英文 4 个字符算 1 个 token，中文 1 个字算 1 个。 */
function estimateTokens(text) {
  const ascii = text.replace(/[^\x00-\x7f]/g, "").length
  return text.length - ascii + ascii / 4
}

/** OpenCode 原样留下的只有文字、工具调用和截短的工具输出；思考过程和图片不留。 */
function keptText(part) {
  if (part.type === "text") return part.text
  if (part.type === "tool-call") return `${part.name}${JSON.stringify(part.input)}`
  if (part.type === "tool-result") return (JSON.stringify(part.result) ?? "").slice(0, TOOL_RESULT_CHARS)
  return ""
}

/** 工具输出自己没有编号，跟着调用它的那条消息算；上一份检查点不算。 */
function groupByMessage(messages) {
  const groups = []
  for (const { id, role, content } of messages) {
    if (id && !content[0]?.text?.startsWith(CHECKPOINT_OPEN)) groups.push({ id, role, tokens: 0 })
    if (groups.length > 0) groups.at(-1).tokens += content.reduce((sum, part) => sum + estimateTokens(keptText(part)), 0)
  }
  return groups
}

/** 从哪条消息开始留，回它的编号；最后一条自己就超了，或者没有可留的，回 undefined，由 OpenCode 决定。 */
export function keepFrom(messages, keepTokens) {
  const groups = groupByMessage(messages)
  let total = 0
  for (let index = groups.length - 1; index >= 0; index--) {
    total += groups[index].tokens
    if (total > keepTokens) return groups[index + 1]?.id
  }
  // 整段都留得下：和 OpenCode 一样只留最近一轮，免得对话在检查点旁边又整份重复一遍
  return (groups.findLast((group) => group.role === "user") ?? groups[0])?.id
}
