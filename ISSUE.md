# 目前存在的问题

- ~~A和D的移动方向貌似反了~~ **已修复 (it-6)** — 移动向量的右向分量符号写反
  （正确为 right = (cos yaw, 0, -sin yaw)）；`tools/verify.mjs` 新增了
  W/A/D 方向自动化测试防止回归。
- ~~部分墙体存在闪烁问题~~ **已修复 (it-6)** — 是共面 z-fighting：
  房间隔墙端面与走廊墙内表面（x=±1.15）完全同面、走廊构件与尾部舱壁
  前表面（z=9.2）齐平、驾驶舱侧墙窗带与整墙段同面重叠、格栅纵轨与横杆
  平行面仅差 1mm。所有端面现已埋入相邻体块内部或精确对接，共面机制已消除。
- ~~静态模型表面仍有颗粒状闪烁~~ **已修复 (it-7)** — 后处理胶片颗粒每帧高速换相且
  强度为 4.5%，导致约 53%–56% 的室内像素在连续帧间明显变化；现改为低强度、
  时域稳定的屏幕空间颗粒。浴室镜面增加真实深度间距，贴花同时补齐
  `polygonOffsetUnits`，避免小角度观察时的深度争抢。

# 额外需求

- ~~可以适配windows系统运行~~ **已完成 (it-6)** — 游戏本体（vite + three）
  本就跨平台；截图/验证工具改用 `tools/common.mjs`：按平台自动查找
  Chrome/Edge/Chromium（可用 `CHROME_PATH` 环境变量覆盖）、去掉了
  POSIX-only 的进程组管理。若 puppeteer 下载 Chromium 失败可用
  `PUPPETEER_SKIP_DOWNLOAD=1 npm install`。
- ~~可以自行调用更好的显卡~~ **已完成 (it-6)** — 渲染器请求
  `powerPreference: 'high-performance'`（浏览器据此选择独显），启动时在
  控制台打印 `[vagrant] GPU: …` 便于确认；工具在 Windows 下附加
  `--force_high_performance_gpu`。若仍被分到核显，请在
  *设置 → 系统 → 屏幕 → 显示卡* 中将浏览器设为"高性能"。
