# 插件接入模板

[简体中文](README.md) | [English](README.en.md) | [首页](../README.md)

此目录保存手动接入模板，地址中的 `.invalid` 是占位符，JSON 能解析不代表插件已安装或发布。正式使用沿用操作者的原 dot 和官方 Secure MCP Tunnel，按[部署指南](../docs/deployment.md)配置真实目标并建立唯一事件订阅。

不要把凭据、callback 地址或运行时 key 写进模板；客户端的 service header 使用受保护的聚合器 key 文件引用。应用授权、长期凭据和插件/事件权限按实际范围批准，不因模板存在而自动授予。

升级后刷新原插件，检查 `get_lark_attachment` 是否提供 `text_offset`、`page` 和 `start_ms`。保留原 dot 和原订阅。

先用 `get_lark_message` 找到附件序号。普通读取可取原件，长文档或语音可用 `next` 的全部字段和原消息、附件序号续读，直到没有下一段或授权到期。音频不可播放时查看 `extracted_text`，Linux 可选本地转写。转写只作内容参考，回复仍返回原会话。
