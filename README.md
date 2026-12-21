# 太舞 · 单板滑雪

用支持 WebGL 的桌面浏览器打开 `index.html` 即可本地游玩。所有运行资源都在项目内。以 Chrome 为测试浏览器。无需服务器、登录或联网。声音由浏览器合成，最高分保存在浏览器本地可用的存储空间。

## 滑行

首页左右键切换雪道，点击雪道名称可以直接选道，按 Enter 出发。系统沿所选路线辅助下滑。可以在道内左右转向和控制速度，途中不支持跨道。想练习推坡可以从 3 号狐步开始。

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
- 华尔兹全线和赛段可单独选择。赛段根据[太舞公布的认证区段](https://www.thaiwoo.com/news/view/id/1096)，用 1123 米长度、1995 米起点海拔、1665 米终点海拔约束拟合。具体出发位置、赛门与终点为游戏布置。
- 滑道宽度、植被、压雪纹理、缆车、酒店与护网为程序化重建，参考[雪场实景](https://chonglihuaxue.cn/info.asp?id=238)。没有完整的高精度测绘、建筑模型或逐门坐标，因此无法保证全场 1∶1。游戏中的坡面和运动反馈仅用于娱乐。
- 三维渲染使用 Three.js r160，许可证见 THREE-LICENSE.txt。本项目为非官方游戏。

## 开发与检查

- `world.js` 负责地形、索道、赛道和旗门。`rider.js` 负责单板与角色姿态。`game.js` 负责输入、物理、计分和界面。
- `python3 build.py` 把网页、数据、渲染库及许可证合并成单文件 `Thaiwoo.html`。可用第一个参数指定输出路径。
- 项目内含处理好的 `mountain.js`。仅在需要更新高程与路线时，安装 Python 的 numpy、scipy、Pillow 后运行 `python3 terrain.py`。原始数据会缓存到 `.terrain/`，重新下载时上游数据可能变化。
- 可选自动测试需要本机 Chrome、Node.js 和 playwright-core。运行 `npm install` 后执行 `npm test` 或 `node verify.cjs Thaiwoo.html`。脚本用固定步长推进时间，检查输入、动作计分、赛段指标、通过与错过旗门、全程抵达终点以及每米三个横向采样点的雪面与底层地形关系。
