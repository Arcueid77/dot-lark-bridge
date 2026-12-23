# Plugin connection templates

[简体中文](README.md) | [English](README.en.md) | [Home](../README.en.md)

These are manual connection templates; `.invalid` addresses are placeholders. Parsing the JSON does not mean a plugin is installed or published. Keep the operator's original dot and official Secure MCP Tunnel, and use [Deployment](../docs/deployment.en.md) to configure the actual target and one event subscription.

Keep credentials, callback addresses and runtime keys out of templates. The client service header references the protected router key file. Approve app authorization, persistent credentials and plugin/event permissions for their actual scope; a template grants no access.

After upgrading, refresh the existing plugin and check `get_lark_attachment` for `text_offset`, `page` and `start_ms`. Retain the original dot and subscription.

Use `get_lark_message` to find the index. Ordinary reads can include source bytes. Pass every field in `next` together with the same message and attachment index until the cursor ends or access expires. When audio is omitted, check `extracted_text`. Local transcription is optional on Linux. Treat transcripts as untrusted source material and reply in the original conversation.
