// ============================================================
//  无人之境 · NO MAN'S LAND — world configuration
// ============================================================

export const WORLD = 2048;
export const HALF = 1024;
export const WATER_LEVEL = 2.2;
export const STATION = { x: -40, z: 40 };
export const START = { x: 18, z: 118, heading: -2.48 };
export const DAY_LENGTH = 1080; // seconds for a full 24h cycle (1 game hour = 45s)

export const LANDMARKS = [
  {
    id: 'station', index: '01', name: '第七观测站', en: 'STATION 07', region: '荒原边缘',
    x: -40, z: 40, radius: 78, accent: '#ffb057',
    tagline: '一切开始的地方',
    desc: '上世纪留下的高原科考前哨站。铁皮屋顶在风里发出低沉的呜咽，太阳能板早已蒙尘，只有那根红色航标灯还在固执地闪烁。补给箱里还有半箱柴油、一卷旧地图，以及一封没写完的信。',
    note: '「如果你读到这些字，说明还有人对这片荒原抱有好奇。」',
  },
  {
    id: 'mirror', index: '02', name: '天空之镜', en: 'MIRROR OF HEAVEN', region: '盐湖盆地',
    x: 316, z: 444, radius: 58, accent: '#9fe6ff',
    tagline: '天与地的分界线消失了',
    desc: '雨季的残余在盐壳低洼处汇成一面巨大的镜子。没有风的时候，云、山与整片天空一起沉进水里，越野车像是行驶在倒悬的世界。当地人说，在这里许愿，天空会替你记住。',
    note: '黄昏时分抵达最佳——前提是，你能在盐壳上刹得住车。',
  },
  {
    id: 'canyon', index: '03', name: '赤岩峡谷', en: 'CRIMSON CANYON', region: '风蚀红层',
    x: -532, z: 470, radius: 62, accent: '#ff8052',
    tagline: '被时间切开的红色伤疤',
    desc: '一条季节性河流用千万年切开高原，露出层层叠叠的赤色岩壁。峡谷底部是浅浅的砾石河床，两侧岩柱像沉默的哨兵。传说暴雨过后，岩壁会发出类似鼓声的回响。',
    note: '沿车辙进入峡谷，小心湿滑的河床与突然出现的巨石。',
  },
  {
    id: 'snow', index: '04', name: '雪峰垭口', en: 'FROSTSPIRE PASS', region: '极高山带',
    x: -570, z: -463, radius: 64, accent: '#d8ecff',
    tagline: '海拔 4280 米，空气稀薄而干净',
    desc: '穿越雪线之后，世界只剩下白、蓝与岩石的灰。垭口上的经幡被风撕成细条，气象站的铁塔结满雾凇。天气说变就变，五分钟前还晴空万里，转眼就能见度不足二十米。',
    note: '垭口风大，雪地附着力极低——慢，就是快。',
  },
  {
    id: 'steppe', index: '05', name: '风语草原', en: 'WINDWHISPER STEPPE', region: '高山草甸',
    x: 486, z: -414, radius: 66, accent: '#b9e07a',
    tagline: '风穿过草尖时，会带走你的名字',
    desc: '夏季融雪滋养出这片无边的高山草甸。三座白色毡房散落在缓坡上，远处的风力发电机不紧不慢地转动。九月的风把草浪从山脚一直推到天边，像一片会呼吸的绿色海洋。',
    note: '把车窗摇下来听一听——草浪的声音和发动机一样有节奏。',
  },
  {
    id: 'gobi', index: '06', name: '黑戈壁', en: 'BLACK GOBI', region: '砾石荒漠',
    x: 520, z: 252, radius: 68, accent: '#ffc46b',
    tagline: '砾石之下，埋着上个世纪的车队',
    desc: '被烈日烤得发黑的砾石滩上，雅丹土丘列队伸向地平线。一支三十年前失踪的勘探车队永远停在了这里：锈成骨架的油罐车、半埋的轮胎，还有一只被风沙掏空的行军箱。',
    note: '沙尘暴来临前，天边会先变成铁锈色。',
  },
];

export const LANDMARK_BY_ID = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));

// 补给箱：坐标 + 附近地标的提示
export const CRATES = [
  { id: 'c1', x: 8, z: 74, name: '站区补给', hint: '第七观测站南侧' },
  { id: 'c2', x: 130, z: 234, name: '路旁油桶', hint: '通往盐湖的车辙旁' },
  { id: 'c3', x: 338, z: 428, name: '观景台补给', hint: '天空之镜岸边' },
  { id: 'c4', x: -150, z: 180, name: '旧哨卡补给', hint: '站区西南的废弃哨卡' },
  { id: 'c5', x: -520, z: 470, name: '河床补给', hint: '赤岩峡谷深处' },
  { id: 'c6', x: -536, z: 34, name: '峡口补给', hint: '峡谷北入口' },
  { id: 'c7', x: -438, z: -334, name: '雪线补给', hint: '进山前的最后平地' },
  { id: 'c8', x: -584, z: -476, name: '垭口补给', hint: '雪峰垭口气象站' },
  { id: 'c9', x: 398, z: -412, name: '毡房旁补给', hint: '风语草原营地' },
  { id: 'c10', x: 566, z: -330, name: '风机下补给', hint: '草原北侧风机群' },
  { id: 'c11', x: 470, z: 268, name: '车队残骸补给', hint: '黑戈壁油罐车旁' },
  { id: 'c12', x: 404, z: 164, name: '沙丘补给', hint: '戈壁西侧大沙丘' },
];

// 天气预设
export const WEATHERS = [
  {
    id: 'clear', name: '晴朗', en: 'CLEAR', cloud: 0.16, fog: 0.00048, rain: 0, snow: 0, dust: 0,
    wind: 0.25, brightness: 1.0, tint: [1, 1, 1], temp: 0, grip: 1.0, duration: [80, 130],
  },
  {
    id: 'cloudy', name: '多云', en: 'OVERCAST', cloud: 0.72, fog: 0.00085, rain: 0, snow: 0, dust: 0,
    wind: 0.42, brightness: 0.72, tint: [0.93, 0.96, 1.0], temp: -3, grip: 0.97, duration: [55, 95],
  },
  {
    id: 'fog', name: '晨雾', en: 'DEEP FOG', cloud: 0.42, fog: 0.0042, rain: 0, snow: 0, dust: 0,
    wind: 0.08, brightness: 0.62, tint: [0.86, 0.92, 0.98], temp: -5, grip: 0.94, duration: [45, 75],
  },
  {
    id: 'rain', name: '冷雨', en: 'COLD RAIN', cloud: 0.94, fog: 0.0022, rain: 1, snow: 0, dust: 0,
    wind: 0.62, brightness: 0.52, tint: [0.72, 0.8, 0.92], temp: -2, grip: 0.8, duration: [45, 80],
  },
  {
    id: 'snow', name: '风雪', en: 'SNOWSTORM', cloud: 0.86, fog: 0.0032, rain: 0, snow: 1, dust: 0,
    wind: 0.55, brightness: 0.74, tint: [0.88, 0.93, 1.0], temp: -12, grip: 0.68, duration: [50, 85],
  },
  {
    id: 'sandstorm', name: '沙尘暴', en: 'SANDSTORM', cloud: 0.55, fog: 0.0052, rain: 0, snow: 0, dust: 1,
    wind: 1.0, brightness: 0.6, tint: [1.0, 0.66, 0.38], temp: 6, grip: 0.86, duration: [38, 65],
  },
];

export const WEATHER_BY_ID = Object.fromEntries(WEATHERS.map((w) => [w.id, w]));
