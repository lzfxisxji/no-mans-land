# 无人之境 · NO MAN'S LAND

一款在浏览器里实时渲染的 3D 开放世界越野探险游戏。驾驶一辆改装越野车深入 2048m × 2048m 的西部无人区，
穿越雪山垭口、高山草甸、黑戈壁、盐湖盆地与赤岩峡谷，探明六处被遗忘的地标，在昼夜与天气的变化中把车辙留在荒原上。

纯前端实现：Three.js r170 + 原生 ES Modules（esbuild 打包为单个 IIFE），**没有任何贴图 / 模型 / 音频素材文件** ——
地形、天空、车辆、建筑、粒子、字体贴图、环境音乐与引擎声全部由代码程序化生成。

**▶ 在线试玩：<https://lzfxisxji.github.io/no-mans-land/>**（GitHub Pages，桌面端 Chrome / Edge / Firefox，需 WebGL2）

![title](screenshots/01-title.png)

## 运行

**方式 A（推荐）**：双击 `play.bat`，脚本会启动本地静态服务器并打开浏览器。

**方式 B（手动）**：

```bash
npm run serve        # python -m http.server 8123
# 浏览器打开 http://127.0.0.1:8123/
```

也可以直接双击 `index.html`（构建产物已提交在 `dist/game.js`，无需先 `npm install`）。
需要支持 WebGL2 的桌面浏览器（Chrome / Edge / Firefox）。

修改源码后重新打包：

```bash
npm run build        # esbuild src/main.js -> dist/game.js
```

## 操作

| 按键 | 功能 |
| --- | --- |
| `W` `A` `S` `D` / 方向键 | 油门 / 转向 / 刹车与倒车 |
| `Space` | 手刹（甩尾漂移） |
| `Shift` | 涡轮增压（消耗涡轮槽） |
| `C` | 切换视角：追尾 / 车头 / 航拍 |
| `M` | 全域测绘图（地标、补给箱、轨迹、行驶统计） |
| `P` | 摄影模式（冻结世界、环绕取景、胶片黑边与胶片调色） |
| `G` | 手动切换天气：晴朗 / 多云 / 晨雾 / 冷雨 / 风雪 / 沙尘暴 |
| `R` | 呼叫救援：拖回最近的已发现地标，补满燃油并修复车体 |
| `T`（按住） | 加速时间流逝（×7） |
| `H` | 隐藏 / 显示 HUD |
| `Esc` | 暂停 / 设置；`E` 关闭发现档案 |
| 鼠标拖拽 / 滚轮 | 环视车辆 / 缩放镜头 |

## 玩法

- **自由探索**：地图上没有固定路线，五条土路车辙只是指引；越过山脊、冲下沙丘、横穿盐湖都可以。
- **地标测绘**：驶入未发现地标的范围并保持在区域内（低速时测绘更快），进度条走满即完成发现，
  弹出该地标的考察档案，并在罗盘 / 小地图 / 测绘图上永久点亮。
- **补给回收**：荒原里散落 12 个补给箱（发光水晶 + 光柱指引），靠近即自动拾取：+30 燃油、+22 车体、涡轮充满。
- **昼夜与天气**：1 小时游戏时间 ≈ 45 秒；天气会按所在群系加权自动演变（沙尘暴偏爱戈壁，风雪偏爱雪山，
  晨雾偏爱盐湖与河道），也可能被 `G` 手动切换。路面抓地力、能见度、气温与光照都会随之变化。
- **车况**：撞击会损伤车体、消耗燃油；燃油耗尽或翻车迷路时可呼叫救援。
- **自动存档**：每 7 秒把进度写入 `localStorage`，回到标题屏可「继续远征」。

## 六个地标

| # | 地标 | 区域 | 看点 |
| --- | --- | --- | --- |
| 01 | 第七观测站 STATION 07 | 站区台地 | 出生点：实验楼、无线电桁架塔、太阳能阵列、集装箱与废弃卡车 |
| 02 | 天空之镜 MIRROR OF HEAVEN | 盐湖盆地 | 浅水盐壳、木栈道与经纬仪、镜面反射 |
| 03 | 赤岩峡谷 CRIMSON CANYON | 赤岩峡谷 | 河谷切割的红色岩壁、岩拱与孤峰 |
| 04 | 雪峰垭口 FROSTSPIRE PASS | 西北雪山 | 积雪垭口、风雪与经幡标架 |
| 05 | 风语草原 WINDWHISPER STEPPE | 东北草甸 | 草丛、野花、杨树与光伏观测桩 |
| 06 | 黑戈壁 BLACK GOBI | 东部戈壁 | 沙丘、雅丹、报废液罐与穹顶骨架 |

每个地标都带有信号灯、光柱、地面脉冲环与专属物件；发现后会留下永久点亮信标。

## 技术构成

| 模块 | 说明 |
| --- | --- |
| `src/worldgen.js` | 确定性噪声（Perlin / fbm / ridged）高度场 769×769，按群系遮罩雕刻雪山、垭口、草原、戈壁、盐湖、峡谷；A* 自动寻路生成五条车辙；地表分类与抓地参数 |
| `src/terrain.js` | 33×33 地形分块（按相机距离显隐）、顶点色 + `onBeforeCompile` 世界空间细节 / 岩层条纹；远景背景山脉环；`Reflector` 自定义水面（波纹扰动、菲涅尔、太阳高光）；512 拓扑测绘图（山体阴影 + 等高线 + 路线） |
| `src/sky.js` | 天空穹顶着色器（渐变、夕阳辉光、太阳/月亮圆盘、星空、两层滚动云与银边）、`FogExp2`、方向光 2048 阴影、半球光、昼夜与黄金时刻调色、曝光联动 |
| `src/weather.js` | 天气状态机 + 按群系加权选天气；雨线 / 雪 / 尘粒子通过 GLSL 环绕相机盒循环；雷电闪光；平滑插值全部环境参数 |
| `src/vehicle.js` | 程序化越野车模型（圆角车身、防滚架、涉水喉、备胎、天线旗帜、车灯/尾灯/刹车灯、涡轮火焰）+ 街机写实驾驶模型（前向/横向速度分解、抓地与漂移、坡度重力、腾空落地、重心俯仰侧倾、假档位/RPM、碰撞损伤） |
| `src/world.js` | 第七观测站与六处地标建筑群、信标光柱着色器、补给箱、岩石/树/灌木/草/花/飞鸟实例化、灯光与动画、碰撞体列表 |
| `src/particles.js` | CPU 粒子池（尘土、尾气、水花、雪粉、落地冲击） |
| `src/effects.js` | 后处理：`RenderPass → UnrealBloomPass → OutputPass → FilmGrade`（径向速度模糊、色差、分离色调、暗角、胶片颗粒、闪电、黑边、淡入淡出） |
| `src/audio.js` | 全程序化 Web Audio：引擎振荡器 + 滤波失真、涡轮啸叫、风噪/胎噪/雨声/沙尘、合成环境配乐与五声音阶拨弦、拾取/扫描/警报复古 SFX |
| `src/ui.js` | 加载屏、标题屏、HUD、Canvas 罗盘 / 仪表 / 小地图、toast、发现档案、全域测绘图、暂停、摄影模式 |
| `src/main.js` | 初始化流水线、输入、追尾/车头/航拍/摄影相机、玩法逻辑（扫描、补给、边界、存档）、主循环 |

### 调试句柄

浏览器控制台里有 `window.__NML__`，可直接调用：
`teleport(x, z, heading)`、`setTime(h)`、`setWeather(id)`、`startPhoto()`、`exitPhoto()`、`openMap()`、`closeMap()`、
`openPause()`、`closePause()`、`beginGame(resume)`，以及 `game / vehicle / atmo / weather / world / terrain / postfx / ui / audio` 对象。

`tools/` 下保留了开发期的路由寻路（`route.mjs`）与无头 Chrome 自动化验证脚本（`shot / play / gallery / flow / resume.mjs`）。

## 实机宣传片

基于本游戏离线逐帧录制的 107 秒宣传片（H.264 + AAC MP4，约 517 MB；因超出 GitHub 单文件限制，成片未随仓库分发，本地导出为 `无人之境_宣传片_1080p60.mp4`，附 `封面.jpg`、`片尾卡.jpg`）。

| 项目 | 参数 |
| --- | --- |
| 画面 | 1920×1080 · 16:9 · 60 FPS · H.264 High@4.2 · yuv420p / bt709 · 6423 帧 |
| 时长 | 107.05 s（配乐 107.05 s，含 3 s 自然尾音） |
| 音频 | AAC-LC 48 kHz 立体声 320 kbps · 全程 numpy 程序化合成的原创配乐与音效 |
| 片源 | 100% 本游戏实时渲染帧（无外部视频/图片素材） |

**结构（39 个镜头）**：冷开场 9 连切（盐湖逆光 / 夜路 / 沙尘暴 / 冷雨闪电 / 风雪 / 峡谷涉水 / 草原 / 戈壁 / 站区）→ 标题卡 → 01 启程（站区黎明、真实追尾视角 HUD、向光行驶、低机位迎面收车）→ 02 地貌巡礼（草原 / 黑戈壁 / 赤岩峡谷 / 雪峰垭口 / 天空之镜，以路牌擦镜转场衔接）→ 03 风雨与昼夜（冷雨、雷暴、沙尘暴、风雪、晨雾、黄金时刻、星夜）→ 04 探索（扫描发现档案、拾取补给、全域测绘图）→ 终章快剪（9 个 0.8 s 闪切 + 数据条）→ 片尾卡。

**制作管线**（全部脚本在 `tools/film/`）：

- `record.mjs`：无头 Chrome + NVIDIA D3D11，`__MANUAL__` 模式关闭 rAF 主循环，按 `FILM.frame(t)` 以 1/60 s 定步推进物理与天气，CDP `Page.captureScreenshot` 逐帧截取，管道直送 ffmpeg（mjpeg → libx264）。支持 `--stills` 抽帧、`--only` 片段、`--scout` 勘景机位。
- `film.js` / `film.css`：字幕引擎（标题、章节卡、地点字幕、天气标签、引言、数据条、片尾卡、黑边、暗部遮罩、闪白、虚拟定时器）。
- `timeline.js`：39 个镜头的完整分镜——每镜头声明初始状态、自动驾驶路径（点到点追踪 + 巡航/急停）、相机函数（`fol` 绕车环绕、`wcam` 自由机位、`bodyCam` 车体绑定、`'game'` 游戏原生追尾相机）、叠加层动画。
- `music.py`：D 小调 100 BPM 的原创配乐，加法合成 pad / lead / bass / pluck / bell / brass，合成鼓组、taiko、riser、whoosh、impact、雷雨风雪沙环境声，噪声脉冲响应卷积混响，分段对齐镜头切点。
- `sheet.py` / `cues.py` / `audio_check.py`：联系表、切点表、分段响度检查。

**质检**：两轮全片录制均 39/39 镜头完成、`errors: 0`；成片 `ffprobe` 校验 1920×1080 / 60 fps / 6423 帧 / 107.05 s / h264 yuv420p bt709 + AAC；抽帧复核标题卡、镜头转场、片尾卡与调色一致性。

## 截图

| | |
| --- | --- |
| ![steppe](screenshots/02-steppe.png) 风语草原 | ![drone](screenshots/03-mirror-drone.png) 天空之镜航拍 |
| ![sunset](screenshots/04-sunset.png) 盐湖日落 | ![night](screenshots/05-night.png) 无人区星夜 |
| ![discovery](screenshots/06-discovery.png) 发现档案 | ![map](screenshots/07-map.png) 全域测绘图 |
| ![rain](screenshots/08-rain.png) 盐湖冷雨 | ![sandstorm](screenshots/09-gobi-sandstorm.png) 黑戈壁沙尘暴 |

---

THREE.JS r170 · WEBGL2 · PROCEDURAL WORLD · NO EXTERNAL ART ASSETS
