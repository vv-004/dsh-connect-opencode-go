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
- **正确的会话标识。** Go 要求每个客户端在 `x-opencode-session` 里发送稳定的会话
  id，用于一致路由和复用 prompt 缓存。适配器在每个请求上都发送 harness 的 Session
  id。
- **额度读数。** 通过插件自己的 Host 路由代理 `GET /v1/usage`，渲染在
  `conversation.composer.dock`；只有当前会话选中的模型属于本路由时才显示。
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

## 获取 API Key

1. 打开 [OpenCode Console](https://opencode.ai/console)，订阅 Go、Go Plus 或 Go
   Teams。
2. 在 **Account → Personal API keys** 里点 **Add API key**，选择持有 Go 订阅的
   workspace，复制 Key（`oc_sk_…`）。
3. 把 Key 交给 harness：

   - **Models 页面** —— 通过 credentials 服务写入 `OPENCODE_API_KEY`（推荐：Key
     不会进入任何配置文件），或
   - 在启动 harness 的环境里导出 `OPENCODE_API_KEY`。

然后在模型选择器里挑一个 Go 模型即可，路由名是 `opencode-go`。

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
- **免费档对话模型仍然不可用。** 在 OpenCode 之外 Console 对它们返回 HTTP 403，
  需要 Go 订阅或按量付费余额。
- **额度读数依赖 Host 路由。** 没有 `webServer` 服务时供应商照常工作，只是不显示
  读数。
- **用量记在你的 workspace 上。** 这里发出的请求和 OpenCode 应用共用同一份 Go 额度。

## 许可证

MIT。
