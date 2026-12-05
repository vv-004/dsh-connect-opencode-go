# dsh-connect-opencode-go

中文 | [English](README.en.md)

把你的 **OpenCode Go** 订阅接进 DeepSeek Harness。

插件在 harness 的 LLM 服务上注册 `opencode-go` 供应商路由，把请求以 Chat
Completions 协议转发到 Go 网关（`https://opencode.ai/inference/go`）。Go 网关上的
对话模型会出现在 harness 的模型选择器里，输入框下方还有一条额度读数，显示 5 小时 /
每周 / 每月限额已经用掉多少。

Go 是固定价订阅（**Go** $10/月，**Go Plus** $40/月），不是按 token 扣费的余额。月度
额度用完后，Go 要么直接拒绝请求，要么在开启 **Extra Usage** 时回落到 Console 余额——
插件如实上报结果，而不是把它藏起来。

## 提供什么

- **一个供应商路由，覆盖全部 Go 模型。** 模型目录来自 `GET /v1/models`，每五分钟
  刷新一次；首次拉取之前、离线、或未配置 Key 时，使用内置的兜底目录，选择器不会是
  空的。决策模型和 embedding 模型会被过滤掉——harness 只路由对话流。
- **设置页填 Key。** 在 **设置 → 模型 → OpenCode Go** 卡片里直接粘贴 Console
  API Key，保存前会先向 Go 网关校验一次：401 就当场拒绝、不落盘；通过才写入
  credentials 服务。也可以在这里移除已存的 Key。
- **输入框下方的额度条。** 选中 Go 模型时显示 5 小时 / 每周 / 每月三个百分比。
- **点击额度条弹出面板。** 大号进度条 + 重置时间 + 每个窗口的说明，外加「本次进程」
  区块：请求数、输入/输出/缓存读取/推理 token，以及按模型拆分的明细。Go 的
  `/v1/usage` 只返回百分比，所以 token 量由插件在每个流式响应结束时本地累加。
- **正确的会话标识。** Go 要求每个客户端在 `x-opencode-session` 里发送稳定的会话
  id，用于一致路由和复用 prompt 缓存。适配器在每个请求上都发送 harness 的 Session
  id。
- **推理档位。** 模型自己声明的 effort（`low`、`high`、`max` 等）会变成 harness 可
  选的推理档位，并作为 `reasoning_effort` 下发。
- **图片。** 声明支持图片输入的模型会收到 harness 已存好的请求图片；纯文本模型则收到
  一行稳定的图片句柄说明。

## 安装

```sh
# 在本仓库根目录执行
dsh plugin install ./dsh-connect-opencode-go
```

也可以让 Plugin Manager 指向这个包目录。

安装后**还需要一步**：把 `opencode-go` 加进 profile 的 `llm-pi-ai` 配置，设置页才会
出现这一行。在 profile 的 `cordis.patch.yml` 里：

```yaml
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      opencode-go:
        apiKeyEnv: OPENCODE_API_KEY
```

原因是：上游 `@deepseek-ai/dsh-llm-pi-ai` 已经自带一个完整的 `opencode-go` 供应商
（四种协议、必需的 `x-opencode-session` 头、带上下文窗口/输出上限/推理档位/token 价格的
模型目录），但它**只在 profile 配置了它时才激活**。设置页只列出已配置的供应商，所以
目录里的休眠条目不显示。加这一行即可，然后重启 harness。

本插件不重复声明这个路由（否则会和 pi-ai 互相报 `DUPLICATE_DIRECTORY`），它提供的是
pi-ai 没有的部分：填 Key 的卡片、额度条、用量面板、本地 token 统计。如果 profile 里
没有启用 pi-ai 的那个供应商，插件会自己注册一个兜底适配器，单独也能用。

## 获取 API Key

1. 打开 [OpenCode Console](https://opencode.ai/console)，订阅 Go、Go Plus 或 Go
   Teams。
2. 在 **Account → Personal API keys** 里点 **Add API key**，选择持有 Go 订阅的
   workspace，复制 Key（`oc_sk_…`）。
3. 把 Key 交给 harness（任选其一）：

   - **设置页**（推荐）—— **设置 → 模型 → OpenCode Go** 卡片里粘贴并保存。插件会先
     向 Go 网关校验，401 就当场拒绝；通过后写入 credentials 服务，Key 不进配置文件。
   - **Models 页面** —— 通过 credentials 服务写入 `OPENCODE_API_KEY`。
   - 在启动 harness 的环境里导出 `OPENCODE_API_KEY`。

然后在模型选择器里挑一个 Go 模型即可，路由名是 `opencode-go`。选中后输入框下方会出现
额度条，点它就能看到完整面板。

## 界面

| 位置 | 内容 |
|---|---|
| 设置 → 模型 → OpenCode Go | 填入 / 显示 / 移除 Console API Key，显示是否已配置、来源是存储还是环境变量 |
| 输入框下方（选中 Go 模型时） | `Go · 5h 12% · 本周 30% · 本月 5%`，点击打开面板 |
| 点击后的面板 | 三个窗口的大号进度条、重置时间、窗口说明；「本次进程」的请求数与 token 明细；按模型拆分 |

面板可以按 Esc 关闭，也可以点遮罩关闭。

## 配置

Loader 行接受以下字段：

| 字段 | 默认值 | 含义 |
|---|---|---|
| `apiKeyEnv` | `OPENCODE_API_KEY` | 每个请求解析 Key 用的凭据引用 |
| `displayName` | `OpenCode Go` | 选择器显示的标签 |
| `baseURL` | `https://opencode.ai/inference/go` | 网关根地址，API 路径会拼在后面 |
| `models` | `[]`（全部） | 把路由收窄到这些模型 id |
| `reasoning` | `true` | 是否下发选中的推理档位 |
| `sessionHeader` | `true` | 是否随请求发送 `x-opencode-session` |
| `retryPolicy` | 普通模式，5 次 | 由 `dsh-llm-retry` 执行的退避策略 |

```yaml
- id: dsh-connect-opencode-go
  name: 'dsh-connect-opencode-go'
  config:
    apiKeyEnv: OPENCODE_API_KEY
    models: [glm-5.3, kimi-k3, deepseek-v4.1-flash]
```

## 失败码

| 情况 | 代码 |
|---|---|
| 解析不到 Key | `MISSING_CREDENTIAL` |
| Key 被拒绝（HTTP 401） | `AUTH` |
| workspace 没有生效的 Go 订阅（HTTP 403） | `QUOTA` |
| 额度耗尽（HTTP 429） | `RATE_LIMIT` |
| 未知模型（HTTP 404） | `UNKNOWN_MODEL` |
| 网关故障（HTTP 5xx） | `SERVER` |
| 流结束但没有可用内容 | `EMPTY_RESPONSE` |

## 说明与限制

- **Go Key 不等于 OpenCode 登录。** 插件用 Console API Key 认证，不走 TUI 的
  `/connect` 浏览器流程。
- **路由目录由 `llm-pi-ai` 提供。** 上游 `@deepseek-ai/dsh-llm-pi-ai` 的内置目录
  已经声明了 `opencode-go`（环境变量同为 `OPENCODE_API_KEY`），所以本插件不重复声明
  目录条目，只贡献适配器与界面——否则两个插件会为同一路由互相报
  `DUPLICATE_DIRECTORY`。如果你在 `llm-pi-ai` 的 `providers` 里也配置了
  `opencode-go`，本插件会沿用那个适配器。
- **免费档对话模型仍然不可用。** 在 OpenCode 之外 Console 对它们返回 HTTP 403，
  需要 Go 订阅或按量付费余额。
- **额度读数依赖 Host 路由。** 没有 `webServer` 服务时供应商照常工作，只是不显示
  读数。
- **token 明细是本地统计。** Go 只返回额度百分比，插件在每个流式响应结束时按
  `usage` 累加；重启 harness 后归零。
- **用量记在你的 workspace 上。** 这里发出的请求和 OpenCode 应用共用同一份 Go 额度。

## 许可证

MIT。
