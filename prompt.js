// 检查点要写什么，以及怎样算写完整。

const SECTIONS = [
  ["一、目标", "用户要做成什么，现在做到哪一步。目标中途变过的，写清从什么变成什么。"],
  ["二、用户的要求", "用户提过的每条要求、偏好、不许做的事，用用户的原话，一条一行。后来改口的只留最新的，注明改过。"],
  ["三、进度", "分「已完成」「进行中」「没做、卡住」三块。已完成的写清结果；成批的活写明做到第几个、一共几个。"],
  ["四、文件", "读过、改过、新建的文件，写完整路径、是什么、改了哪里、现在是什么状态。接着干要用到的都列上。"],
  ["五、细节", "接着干离不开的具体内容：数字、名字、设定、命令、参数、网址、查到的资料结论。没存进文件的代码和文字，把关键的原样抄下来。"],
  ["六、报错和解决", "遇到过的报错原文、原因、怎么解决的；试过不行的办法也写上，免得再试一遍。"],
  ["七、决定和理由", "定下来的做法、为什么这么定、放弃了哪些方案。"],
  ["八、下一步", "用户最后一条消息的原话、停在哪里、接下来先做什么，按顺序列。"],
]

const heading = (title) => `## ${title}`

export const CHECKPOINT_PROMPT = `先停下手头的活，不要调用工具，也不要接着做任务。对话马上要压缩，请把上面的整段对话写成一份检查点。
接手的人只看得到这份检查点和最后一小段对话，前面的全都看不到，所以宁可写长，不要漏。

照下面八节写，标题一字不改，按这个顺序，每节都要有；没有内容的写「无」：

${SECTIONS.map(([title, hint]) => `${heading(title)}\n${hint}`).join("\n\n")}

要求：
- 用中文写。路径、命令、代码、报错、网址、名字、数字照原样，不翻译、不改写、不取整。
- 从头到尾过一遍整段对话，不要只写最近的部分。
- 长短看内容：对话长、事情多，写几千字是正常的；事情少就短，不凑字数。整份不超过 15000 字。
- 只写对话里真有的。验证过的和只是猜的、打算做的分开写清楚。
- 对话开头有 <conversation-checkpoint> 的话，那是上一份检查点：里面还有用的内容整条搬过来，不要越抄越短；和后面对话冲突的，以后面的为准。要超字数了，先精简早就做完的事。
- 密码、密钥只写存在哪里；只在对话里给过、没存到别处的，才照抄。
- AGENTS.md 之类的固定规则、工具说明不用写，接手的人另外会拿到。
- 直接从「${heading(SECTIONS[0][0])}」开始输出，前后不加别的话，整份不要包在代码块里。`

/** 去掉模型可能多写的东西：思考内容、第一节标题之前的开场白。 */
export function cleanCheckpoint(text) {
  const answer = text.replace(/^[\s\S]*<\/think>/, "")
  const start = answer.indexOf(heading(SECTIONS[0][0]))
  return (start === -1 ? answer : answer.slice(start)).trim()
}

/** 缺了哪几节；标题要按顺序各占一行，最后一节还要有内容（防止写到一半断掉）。 */
export function missingSections(summary) {
  const lines = summary.split("\n").map((line) => line.trim())
  let from = 0
  const missing = []
  for (const [title] of SECTIONS) {
    const at = lines.indexOf(heading(title), from)
    if (at === -1) missing.push(title)
    else from = at + 1
  }
  const last = SECTIONS.at(-1)[0]
  if (missing.length === 0 && !lines.slice(from).some(Boolean)) missing.push(last)
  return missing
}
