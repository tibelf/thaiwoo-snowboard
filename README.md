# 太舞 · 单板滑雪

用支持 WebGL 的桌面浏览器打开 `index.html` 即可本地游玩。游戏本体支持离线运行。沿线对照可选加载卫星图，未缓存时需要联网。声音由浏览器合成，最高分保存在浏览器本地可用的存储空间。

## 滑行

首页默认选择 **4C 华尔兹**。选择模式后按 Enter 或点击「开始滑行」。

- **全程滑行**从海拔 2142.4 米滑至 1656.9 米，三维中心线约 2073 米，落差 485.5 米，含两端连接段。海拔图上的圆点对应分段位置。游戏依次记录山顶出发、山脊弯道、赛段入口、长坡大弯和小镇缓坡五段用时，终点显示明细。
- **旗门赛**从同一条雪道约 726 米处开始，滑行 1123 米，经过 22 组模拟旗门。前往下一组红旗或蓝旗时可参考屏幕上的方向和距离。

在华尔兹首页按 **V** 或点击「沿线对照」。用左右键或滑块查看 17 个地图点，空格切换上坡和下坡，Esc 返回。「加载卫星图」把当前朝向、游戏路线、索道和魔毯叠到同一地点的影像上。参见[逐段对照与精度说明](WALTZ.md)。

点击「更多雪道」或用左右键可切换路线。系统沿所选路线辅助下滑。可以在道内左右转向和控制速度，途中不支持跨道。想练习推坡可以从 3 号狐步开始。

| 按键 | 动作 |
| --- | --- |
| A / D 或左右方向键 | 左右转弯、立刃 |
| W 或上方向键 | 压低重心加速 |
| S 或下方向键 | 横板推坡，配合左右键练习落叶飘 |
| Shift | 按住刹停 |
| Q / E | 在雪面上做板头或板尾平花 180° |
| 空格 | 按住蓄力，松开起跳 |
| 腾空时 Q / E | 左右转体，接近 180° 的整数倍时松开 |
| 腾空时 F | 抓板 |
| C / M | 切换三个跟随视角 / 开关声音 |
| H / Esc / R | 帮助 / 暂停或返回 / 从起点重滑 |

平花、跳跃、转体和抓板可得分。在 3.5 秒内衔接动作可叠加倍率，最高 5 倍。落地时横板角度过大会失速。华尔兹赛段设有 22 组游戏旗门，穿过同色两旗之间的区域即可得分。

## 场地范围与精度

- 场景单位为米。用 [山脊浪尖太舞地图](https://www.ridgetide.cn/maps/taiwu/) 整理的 [雪道](https://www.ridgetide.cn/maps/data/pistes_tw.geojson) 和 [索道](https://www.ridgetide.cn/maps/data/lifts_tw.geojson) 折线重建 16 条可选路线及主要索道走向。原始地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，衍生路线数据按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。
- 以东经 115.44°、北纬 40.883° 为平面原点，海拔 1600 米为三维坐标的高度原点。周边地形来自 [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 的 SRTM Terrarium 高程瓦片，当地网格间距约 29 米。细分网格只作插值。沿线做了平滑、去除局部逆坡和横向整平，按三维中心线估算长度与落差。部分轨迹包含连接段，和[太舞雪道图](https://www.thaiwoo.com/p/huaxueditu2018)上的单道区段不完全对应。
- 4C 华尔兹按 [OpenSkiStats](https://github.com/dhimmel/openskistats) 收录的 [17 个地图点](https://www.openstreetmap.org/way/738105357) 重建，按实际米制比例计算水平距离和高程。旗门赛沿用相同的平面路线，单独调整坡度以拟合[项目引用的比赛参数](https://www.thaiwoo.com/news/view/id/1096)，赛程 1123 米，海拔 1995 至 1665 米。真实起终点和旗门坐标尚未核实。
- 华尔兹的五个分段用于游戏计时。模拟道宽约 30 至 50 米，碰撞边界、压雪面和护网使用同一条宽度曲线。4 号索道、五段魔毯由地图定位。林线、半山站与山脚建筑群参考 Esri World Imagery 的俯视轮廓。具体树木、站房、钟楼、吊厢、造雪机和路牌由程序模拟。缺少逐段实测雪面、建筑尺寸和地面视角，无法确认 1∶1 实景还原。
- 三维渲染使用 Three.js r160，许可证见 THREE-LICENSE.txt。本项目为非官方游戏。

## 开发与检查

- `waltz-map.js` 存放 4C 与沿线设施的地图坐标，优先于 `mountain.js` 内的旧 4C 轨迹。`waltz.js` 负责华尔兹全程与赛段的几何拟合、宽度曲线和沿线设施。`world.js` 负责地形、索道、赛道和旗门。`rider.js` 负责单板与角色姿态。`game.js` 负责输入、物理、计分和界面。
- `python3 build.py` 把网页、数据、渲染库及许可证合并成单文件 `Thaiwoo.html`。可用第一个参数指定输出路径。
- 项目内含处理好的 `mountain.js`。仅在需要更新高程与路线时，安装 Python 的 numpy、scipy、Pillow 后运行 `python3 terrain.py`。原始数据会缓存到 `.terrain/`，重新下载时上游数据可能变化。
- 可选自动测试需要本机 Chrome、Node.js 和 playwright-core。运行 `npm install` 后执行 `npm test` 或 `node verify.cjs Thaiwoo.html`。脚本用固定步长推进时间，检查输入、动作计分、17 个地图点与雪面网格、16 段中心线、索道交叉、两种模式的平面路线一致性、赛段指标、全部过门与漏门、分段计时与重置、全程抵达终点以及每米三个横向采样点的雪面与底层地形关系。
- 使用 Chromium 可设置 `CHROME_BIN` 为浏览器可执行文件的完整路径。浏览器限制本地文件访问时，可用 `python3 -m http.server 8081 --bind 127.0.0.1` 运行当前目录，并给测试设置 `TEST_BASE_URL=http://127.0.0.1:8081/`。

## GitHub Pages 发布

运行 `npm run build:pages` 生成 `_site/`。发布目录包含自包含的游戏首页、Three.js 许可证、关闭 Jekyll 的标记、源码版本记录和独立的画面对比页。卫星图按需从上游加载，不包含本地缓存或工作区文件。

[拖动对比华尔兹新旧画面](https://tibelf.github.io/thaiwoo-snowboard/compare/)。对比页使用山顶、510 米和 1420 米处的游戏截图。游戏首页不会加载这些图片。

将 `_site/` 的内容提交到 `gh-pages` 分支根目录。在仓库的 **Settings → Pages** 将 **Source** 设为 **Deploy from a branch**，选择 **gh-pages** 和 **/(root)**，然后保存。Pages 是否可用于当前私有仓库取决于 GitHub 账户方案。发布游戏无需更改仓库可见性。

后续更新需要重新构建并推送 `gh-pages` 分支。`version.json` 中的 `source_commit` 可用于核对线上版本。GitHub Pages 完成构建后，以 Pages 设置页面显示的地址为准。
