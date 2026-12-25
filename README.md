# opencode-detailed-checkpoint

OpenCode 插件：压缩对话时写一份详细的中文检查点，换掉自带那份从简的。

*An OpenCode v2 plugin that replaces the terse built-in compaction summary with a detailed, eight-section checkpoint written in Chinese, and keeps the prompt prefix stable when used with opencode-mem, so local models don't re-read the whole conversation on every message.*

## 它做什么

**1. 检查点写得详细。** 自动压缩和 `/compact` 时，按八节写：目标、用户的要求、进度、文件、细节、报错和解决、决定和理由、下一步。上限 15000 字，长短看内容。它接在当前对话后面写，看得到完整对话。缺了哪一节或者出错，就退回 OpenCode 自带的压缩。

**2. 最近的对话原样留下。** OpenCode 自动压缩时提前在后台写检查点，那时不看 `compaction.keep.tokens`，只留最后一小段。这个插件自己定起点，后台、前台、手动压缩都留最近约 4 万 token。工具输出只留前 1250 字、思考过程不留，这是 OpenCode 自己的规则。

**3. 配合 [opencode-mem](https://www.npmjs.com/package/opencode-mem) 时不再重读整段对话。** opencode-mem 每次发消息都会换一批记忆，放在整段对话前面。本地模型只能沿用开头没变的部分，前面一换，后面就得全部重读。这个插件把记忆固定到触发它的那条消息后面，以后每次只读新加的部分，同一段对话里带过的记忆也不重复带。没装 opencode-mem 也能用，只是没有这一条。

## 安装

在 `~/.config/opencode/opencode.json` 的 `plugins` 里加一行，然后重开 OpenCode：

```json
{
  "plugins": [
    "opencode-mem@3.1.1",
    "github:wwfwwwe/opencode-detailed-checkpoint"
  ]
}
```

想固定在某一版，就在地址后面加 `#` 和提交号。

用 opencode-mem 的话，这个插件**必须排在它后面**，不然看不到它加的记忆。

## 设置

`keepTokens` 是原样留多少最近的对话，默认 40000。模型上下文不到 128K 的话，建议调小：

```json
{ "package": "github:wwfwwwe/opencode-detailed-checkpoint", "options": { "keepTokens": 15000 } }
```

## 改内容

要写哪几节、最长多少字，都在 `prompt.js` 里。想改就把仓库克隆到本地，`plugins` 里写那个文件夹的完整路径。文件夹不要放在 `~/.config/opencode/plugins` 下：那里的插件会先加载，就排到 opencode-mem 前面去了。

日志在 OpenCode 的日志里搜 `[checkpoint]`，会写检查点多少字、用了多久、沿用和新读了多少 token。

## 测试情况

- 用 OpenCode 2.6.5 和 2.6.7、opencode-mem 3.1.1 跑过后台压缩、前台压缩、手动压缩、二次压缩、重启、带图片的消息、写坏退回。
- 模型用的是模拟服务，只检查流程和缓存。一段 2.8 万 token 的对话里再发一条消息，重读量从约 2.1 万降到约 120 token。
- 真模型和桌面版只简单用过，检查点的质量还没系统测过。
- 检查点写得长，压缩花的时间也会比自带的久。

## 致谢

分节、写完检查、写坏退回自带压缩，这几个做法参考了 [shariqriazz/opencode-smart-compaction](https://github.com/shariqriazz/opencode-smart-compaction)（MIT），代码是重新写的。

## 许可

MIT
