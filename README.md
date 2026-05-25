# 语音输入法

这是一个为三天产品开发比赛准备的语音输入法项目，目标是帮助用户通过语音更快、更轻松地完成文本输入。

## 项目目标

- 实现语音转文字的基础输入流程
- 支持自动标点、换行和常用语音命令
- 提供自定义词库，提升专业词、人名、课程名等场景下的识别体验
- 在准确度、易用性、响应速度和成本之间取得平衡

## 项目结构

```text
voice-typing-ime/
├─ frontend/   # React + TypeScript + Vite 前端
├─ backend/    # Spring Boot + Java 17 后端
├─ docs/       # 需求分析、产品说明和答辩资料
├─ README.md
└─ .gitignore
```

## 本地开发

启动前端：

```powershell
cd frontend
npm run dev
```

启动后端：

```powershell
cd backend
mvn spring-boot:run
```

## 离线识别模型

后端离线识别使用 Vosk。请下载中文小模型并解压到：

```text
backend/models/vosk-model-small-cn-0.22
```

模型下载地址：

```text
https://alphacephei.com/vosk/models
```

放入模型并重启后端后，前端会显示：

```text
Offline Vosk model：可用
```

## 初步功能规划

- 点击麦克风开始/停止输入
- 实时显示识别文本
- 一键复制识别结果
- 支持撤销、清空和快速修改
- 支持会议记录、课堂笔记、邮件输入等场景模板
- 后端预留云端语音识别服务接口

## 开发节奏

第 1 天：完成语音输入主流程和基础界面。

第 2 天：加入自动标点、语音命令、自定义词库和后端接口。

第 3 天：完善演示场景、性能指标、产品说明和答辩材料。
