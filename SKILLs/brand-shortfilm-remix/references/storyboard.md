# 分镜与恢复计划格式

制作计划保存为 UTF-8 JSON 或等价 Artifact。字段可按项目增减，但每个视频片段至少保留以下结构。

    {
      "schemaVersion": 1,
      "runId": "brand-shortfilm-2026-...",
      "brief": {
        "brand": "Aster",
        "objective": "一句话说明传播目标",
        "audience": "目标受众",
        "cta": "行动号召",
        "durationSeconds": 30,
        "aspectRatio": "16:9"
      },
      "referenceStudy": {
        "source": "参考片文件名",
        "beats": [{ "time": "00:00-00:04", "observation": "...", "reuse": "节奏机制" }]
      },
      "brandAssets": [{ "name": "aster-wordmark.png", "purpose": "片尾和尾帧海报" }],
      "shots": [{
        "id": "S01",
        "seconds": 6,
        "firstFrame": "角色和产品的起始状态",
        "lastFrame": "交给下一段的状态",
        "action": "一个连续动作和方向",
        "materialState": "此段材质和变化边界",
        "handoff": "与 S02 的姿态、道具和声音交接",
        "videoPrompt": "可直接交给视频模型的提示词",
        "status": "planned"
      }],
      "deliverables": ["storyboard", "keyframes", "previewCut", "finalVideo", "tailPoster", "socialCopy"],
      "approval": { "stage": "brief", "required": ["brief", "storyboard", "previewCut"] },
      "resumeFrom": "S01"
    }

status 使用 planned、generated、approved、failed 或 skipped。片段失败时只重试失败片段，并在 resumeFrom 指向它。firstFrame 和 lastFrame 必须能从实际文件追溯，不能只留模型返回的描述。
