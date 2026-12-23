# Agent Note：一次性 macOS 测试沙箱

Status: proposed

[English](2026-12-23-disposable-macos-sandbox.md) | 中文

## Problem

在宿主机测试 CSP 可能将测试状态与所有者现有应用数据混合。macOS 测试环境需要可识别的基线和一次性会话，且不能暴露宿主机个人目录。

## Proposal

在 Apple Silicon 上使用 UTM 的 Apple Virtualization 后端。准备干净、已停止的 macOS 黄金镜像，配置四个虚拟处理器、12 GiB 内存、稀疏的 32 GiB 磁盘和共享 NAT。禁用目录共享、剪贴板共享及麦克风输入。将黄金虚拟机包存放在所有者指定的仓库外位置，在被忽略的工作区状态中记录其身份和哈希。每次会话克隆黄金镜像，以 UTM 一次性模式启动克隆，并在停止后仅删除经过验证的受管理克隆。提供明确的启动、停止、状态、清理、截图和完整性检查。源码、报告和脚本保存在规范工作区。

## Alternatives considered

- 在宿主机运行测试：会混合测试状态与个人应用状态。
- 直接以一次性模式启动黄金镜像：与已注册基线及其元数据的隔离较弱。
- 仅按名称前缀删除：可能误删无关虚拟机或黄金镜像。

## Acceptance criteria

- AC1 — 干净的 macOS ARM64 黄金虚拟机使用指定资源，且不共享宿主机目录或剪贴板（verification: manual | unit）
- AC2 — 每次会话以独立标识的一次性克隆启动；正常关闭后移除会话包，不修改黄金镜像（verification: manual | unit）
- AC3 — 连续两个真实会话证明第一个会话中的应用、文件、设置及数据库更改在第二个会话中不存在；黄金镜像哈希一致（verification: manual）
- AC4 — 测试中断关闭、陈旧会话恢复、清理失败及黄金镜像保护；身份不确定时保留对象而不是删除（verification: manual | unit）
- AC5 — 明确的证据导出与范围内文档说明存储、NAT 限制、清理恢复和实测磁盘用量（verification: docs gate | manual）

## Risks

NAT 不能隔离所有宿主机网络服务。监控进程停止或宿主机崩溃可能延迟清理虚拟机包；必须测试 UTM 一次性覆盖层和后续恢复。32 GiB 客户机可能没有足够工作空间。没有真实客户机证据时，不得声称已验证隔离或自动删除。
