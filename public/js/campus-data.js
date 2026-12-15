/** 龙湖校区示意图。标绘使用原图像素，转换后沿用寻路引擎的坐标单位。 */
export const GRAPH_VERSION = 'longhu-2';
export const PIXELS_PER_UNIT = 7;
const units = pixels => pixels / PIXELS_PER_UNIT;
export const JUNCTIONS = [];
export const ROADS = [];
const junctions = new Map();
function point(x, y, name = '') {
  const code = `j-${x}-${y}`;
  if (!junctions.has(code)) {
    const node = { code, x: units(x), y: units(y), name };
    junctions.set(code, node);
    JUNCTIONS.push(node);
  }
  return code;
}
function road(name, kind, points) {
  const ids = points.map(([x,y]) => point(x,y,name));
  for (let i = 1; i < ids.length; i++) ROADS.push([ids[i-1],ids[i],kind,name]);
}
const across = (name,y,xs,kind = 'road') => road(name, kind, xs.map(x => [x,y]));
const down = (name,x,ys,kind = 'road') => road(name, kind, ys.map(y => [x,y]));

// 校门、运动区与教学区
across('六合路',59,[28,139,240,418,595]);
across('创业路',206,[28,52,124,227,245,270,322,375,418,500,581]);
across('恩师路',307,[270,322,375,418,500,574]);
across('朴实路',400,[28,52,82,151,201,235,270,313,374,418,483,540,569]);
down('文昌路',28,[59,206,400,567,790,939,1161]);
down('创业路西段',52,[206,296,400,488,529]);
down('员工路',270,[206,238,275,307,353,400,441,480]);
down('自力路',418,[59,103,171,206,234,307,351,400,441,490,513,568,623,664,700,742,790,828,875,939,957,1008,1071,1110,1161],'main');
road('升达东路','road',[[595,59],[581,206],[574,307],[569,400],[562,513],[559,568],[555,623],[550,700],[543,790],[540,844],[537,875],[528,939],[524,1008],[519,1071],[515,1132]]);
road('紫荆山南路','main',[[625,35],[613,206],[600,400],[590,568],[575,790],[567,862],[560,939],[553,1071],[546,1161]]);
across('东门路',400,[569,600]);
// 中央区与艺文湖
across('体育馆南路',529,[52,85,111,160,201],'path');
across('升达大道',567,[28,45,52,124,201],'main');
across('明德北道',513,[201,270,303,341,374,418,506,562]);
across('明德南道',623,[201,271,315,361,418,506,555],'main');
across('员工路南段',480,[201,270],'path');
across('艺文路',700,[201,251,302,361,385,418]);
across('更生路',790,[28,45,99,159,201,247,302,343,385,418,484,524,543]);
down('勤俭路',201,[400,438,480,513,529,567,623,664,700,733,790,845,878,924]);
down('艺文西路',302,[700,742,790],'path');
across('明德东路',568,[418,462],'path');
across('图书馆南路',700,[418,444],'path');
road('宿舍区西路','path',[[444,700],[478,724],[512,754],[524,790],[519,844]]);
across('工人宿舍路',677,[45,111,147,201],'path');
down('学子路',45,[567,677,733,790,847,939,1027,1107,1161]);
across('校医院南路',733,[45,111,147,201],'path');
// 湖畔步道与桥梁
road('湖北道','path',[[201,845],[249,852],[302,870],[343,875],[418,875],[484,875],[519,844],[540,844]]);
road('湖南道','path',[[201,924],[232,944],[269,948],[302,944],[358,959],[418,957],[480,944],[528,939]]);
road('西湖路','path',[[99,790],[99,847],[99,939],[99,1027],[99,1107],[99,1161]]);
road('自治路','path',[[99,939],[118,893],[128,862],[147,850],[179,845],[201,845]]);
road('湖滨路','path',[[201,924],[220,964],[236,1023],[249,1071],[264,1131],[284,1203]]);
road('南读路','path',[[158,1161],[163,1131],[218,1131],[264,1131]]);
road('樱花路','path',[[99,939],[128,948],[138,980],[161,1019],[175,1105],[163,1131]]);
road('樱花湖北路','path',[[161,1019],[215,1006],[236,1023]]);
across('力行路',1071,[249,337,418,470,519,553]);
road('南环路','road',[[207,1230],[257,1213],[284,1203],[351,1181],[418,1161],[460,1148],[515,1132]]);
// 东侧生活区
across('聚达道',939,[528,560,594,628,683]);
across('好学路',1027,[594,628,668,683]);
across('校园北路',862,[567,594,628,683]);
down('强国路',594,[862,899,939,977,1027]);
down('东区路',683,[862,899,939,977,1027]);

across('宿舍南路',1161,[28,45,99,158],'path');
across('大门南路',939,[28,45,99]);

// 每个场所只连接楼门口附近的道路，避免规划结果抄近路穿楼。
function place(x,y,w,h,...entrances) {
  return { x:units(x), y:units(y), w:units(w), h:units(h),
    access:entrances.map(([u,v]) => {
      const j = junctions.get(`j-${u}-${v}`);
      if (!j) throw new Error(`场所接入点不存在: ${u},${v}`);
      return j.code;
    }) };
}

/* ===================== 建筑 ===================== */
export const BUILDINGS = [
  /* ---------- 校门 ---------- */
  { code: 'gate-north', name: '北门', alias: '北校门', category: 'gate',
    ...place(418,72,44,20,[418,59]), shape: 'gate',
    open: '06:00 - 23:00', note: '北端出入口，连接六合路，夜间 23:00 后关闭。',
    keywords: '北门 校门' },
  { code: 'gate-west', name: '大门', alias: '正门 主门 西门', category: 'gate',
    ...place(43,567,38,23,[45,567]), shape: 'gate', landmark: 1,
    open: '全天开放', note: '校园主入口，位于西侧文昌路，门口即升达大道。',
    keywords: '大门 正门 主门 入口 文昌路' },
  { code: 'gate-east', name: '东门', alias: '东校门', category: 'gate',
    ...place(583,400,33,21,[569,400],[600,400]), shape: 'gate',
    open: '06:30 - 22:30', note: '东侧出入口，毗邻紫荆山南路与综合楼。',
    keywords: '东门 校门 紫荆山南路' },
  { code: 'gate-south', name: '南门', alias: '南校门', category: 'gate',
    ...place(548,1071,33,21,[553,1071],[519,1071]), shape: 'gate',
    open: '06:00 - 23:00', note: '东南出入口，靠近万林大楼与东侧宿舍区。',
    keywords: '南门 校门' },

  /* ---------- 北部：宿舍与生活 ---------- */
  { code: 'dorm-north', name: '学生宿舍北区', alias: '北区宿舍 9号楼 19号楼 29号楼', category: 'dorm',
    ...place(145,141,171,101,[139,59],[124,206]), shape: 'rect', floors: 6,
    note: '含 9 号楼与 19-29 号楼，靠近北门、升达生活馆与篮球场。',
    service_code: 'dorm-repair', keywords: '宿舍 公寓 北区 9号楼 住宿 报修' },
  { code: 'life-hall', name: '升达生活馆', alias: '生活馆 超市', category: 'service',
    ...place(267,152,52,79,[245,206]), shape: 'rect', landmark: 1,
    open: '07:00 - 23:00',
    note: '校园综合生活服务体，含超市、文印、理发、银行 ATM 与快递代收。',
    service_code: 'card-recharge', keywords: '生活馆 超市 打印 复印 理发 ATM 快递 一卡通' },
  { code: 'bld-shijin', name: '时金大楼', alias: '时金楼', category: 'teach',
    ...place(503,103,139,35,[418,103]), shape: 'rect', floors: 5,
    open: '07:00 - 22:00', note: '北部教学大楼，与道镕大楼相邻。',
    keywords: '时金 教学楼 上课' },
  { code: 'bld-daorong', name: '道镕大楼', alias: '道镕楼', category: 'teach',
    ...place(501,170,131,38,[418,171],[500,206]), shape: 'rect', landmark: 1, floors: 6,
    open: '07:00 - 22:00',
    note: '主教学大楼，含阶梯教室与公共课教室，信息工程学院部分课程在此。',
    keywords: '道镕 教学楼 上课 教室' },

  /* ---------- 北部：体育与教学 ---------- */
  { code: 'track', name: '田径运动场', alias: '体育场 操场 足球场', category: 'sport',
    ...place(124,302,124,167,[124,206],[52,296]), shape: 'stadium', landmark: 1,
    open: '06:00 - 22:30',
    note: '标准 400 米塑胶跑道与足球场，位于校园西北角，早晚开放，夜间有照明。',
    keywords: '操场 田径 体育场 跑步 足球 运动 体测' },
  { code: 'bld-training', name: '综合实训大楼', alias: '实训大楼 A座 B座', category: 'lab',
    ...place(349,254,112,74,[375,206],[322,307],[270,238]), shape: 'rect', floors: 6,
    open: '07:30 - 22:00',
    note: '分 A、B 两座，含通讯实验室、3D 打印实验室与建工实训中心。',
    service_code: 'lab-safety', keywords: '实训 实验 实验室 通讯 3D打印 建工' },
  { code: 'bld-zixun', name: '资讯大楼', alias: '资讯楼', category: 'teach',
    ...place(500,237,135,40,[500,206],[418,234]), shape: 'rect', floors: 5,
    open: '07:00 - 22:00', note: '信息类教学与实验场所，靠近东门。',
    keywords: '资讯 教学楼 信息' },
  { code: 'bld-shangguan', name: '商管大楼', alias: '商管楼', category: 'teach',
    ...place(496,293,127,28,[418,307]), shape: 'rect', floors: 5,
    open: '07:00 - 22:00', note: '商科与管理类教学大楼。',
    keywords: '商管 商科 管理 教学楼' },
  { code: 'bld-teach', name: '教学楼（1-4 号楼）', alias: '教学1号楼 教学2号楼 教学3号楼 教学4号楼', category: 'teach',
    ...place(347,354,116,58,[322,307],[374,400]), shape: 'rect', floors: 5,
    open: '07:00 - 22:00', note: '公共课教学楼群，四栋连排，位于恩师路南侧。',
    keywords: '教学楼 1号楼 2号楼 3号楼 4号楼 上课' },

  /* ---------- 中北部：体育场馆与餐饮 ---------- */
  { code: 'bld-shixun', name: '实训楼', alias: '实训楼', category: 'lab',
    ...place(82,428,41,37,[82,400]), shape: 'rect', floors: 4,
    open: '08:00 - 21:30', note: '西侧实训场所，毗邻万兴体育馆。',
    keywords: '实训 实验' },
  { code: 'gym', name: '万兴体育馆', alias: '体育馆', category: 'sport',
    ...place(84,488,48,55,[52,488],[85,529]), shape: 'rect', landmark: 1, floors: 2,
    open: '08:00 - 21:30',
    note: '室内球类场馆，含篮球、排球、乒乓球与羽毛球厅，体育课与大型活动在此举办。',
    keywords: '体育 体育馆 万兴 篮球 羽毛球 排球 乒乓球 运动' },
  { code: 'bld-jiangong', name: '建工院', alias: '建筑工程学院', category: 'lab',
    ...place(96,751,51,30,[111,733]), shape: 'rect', floors: 4,
    open: '08:00 - 21:30', note: '建筑工程学院实训场所。',
    keywords: '建工 建筑 实训' },
  { code: 'canteen-north', name: '北食堂', alias: '一食堂 北餐厅', category: 'dining',
    ...place(330,438,46,42,[313,400]), shape: 'rect',
    open: '06:30 - 21:00', note: '北部餐饮区，靠近教学区与实训楼。',
    keywords: '食堂 吃饭 早餐 北食堂' },
  { code: 'canteen-longhu', name: '龙湖食府', alias: '龙湖餐厅', category: 'dining',
    ...place(383,438,43,48,[374,400],[418,441]), shape: 'rect',
    open: '06:30 - 21:00', note: '特色餐饮与聚餐场所。',
    keywords: '食堂 龙湖 吃饭 聚餐' },
  { code: 'bld-yihe', name: '怡和园', alias: '怡和园', category: 'service',
    ...place(90,701,56,30,[111,677]), shape: 'rect',
    open: '07:00 - 22:00', note: '校园接待与休闲场所。', keywords: '怡和园 接待 休闲' },
  { code: 'bld-zonghe', name: '综合楼', alias: '综合大楼', category: 'admin',
    ...place(478,454,89,76,[483,400],[418,441]), shape: 'rect', floors: 8,
    open: '07:00 - 22:30',
    note: '多功能综合楼，含报告厅、学术交流中心与办公区域。',
    keywords: '综合楼 报告厅 讲座 办公' },
  { code: 'bld-zimian', name: '自勉堂', alias: '自勉堂', category: 'scenic',
    ...place(542,454,31,76,[540,400]), shape: 'rect',
    note: '校园文化场所，位于综合楼东侧。',
    keywords: '自勉堂 文化 活动' },

  /* ---------- 中部：行政与图书（校园核心） ---------- */
  { code: 'bld-admin', name: '行政大楼', alias: '行政楼', category: 'admin',
    ...place(270,565,71,73,[201,567],[271,623],[270,513]), shape: 'rect', landmark: 1, floors: 7,
    open: '08:30 - 17:30',
    note: '学生处、教务处、资助中心办公地，位于升达大道东端。A 座办证明，C 座办后勤。',
    service_code: 'grade-report', keywords: '行政楼 学生处 教务处 学籍 成绩单 证明 盖章 奖助' },
  { code: 'plz-mingde', name: '明德讲坛', alias: '明德坛', category: 'scenic',
    ...place(336,564,46,61,[341,513],[315,623]), shape: 'rect',
    note: '行政大楼东侧的文化地标，常举办讲座与读书活动。',
    keywords: '明德讲坛 讲座 广场' },
  { code: 'bld-library', name: '图书馆', alias: '老图书馆', category: 'lib',
    ...place(508,568,80,73,[462,568],[506,513],[506,623]), shape: 'rect', landmark: 1, floors: 6,
    open: '07:00 - 22:00',
    note: '校园标志性建筑，位于自力路东侧。一层总服务台可激活借阅权限，设静音自习区与研讨间。',
    service_code: 'library-seat', keywords: '图书馆 自习 借书 研讨间 座位 复习' },

  /* ---------- 中南部：艺文区 ---------- */
  { code: 'bld-yiwen', name: '艺文大楼', alias: '艺文楼', category: 'teach',
    ...place(147,639,76,57,[147,677],[201,664]), shape: 'rect', floors: 5,
    open: '07:00 - 22:00', note: '艺术类教学大楼，南侧为工人宿舍。',
    keywords: '艺文 艺术 教学楼' },
  { code: 'plz-yiwen', name: '艺文广场', alias: '艺文广场', category: 'scenic',
    ...place(252,663,63,52,[201,664],[251,700]), shape: 'round', landmark: 1,
    note: '露天文化活动广场，社团招新与迎新晚会主会场，东侧为艺文湖。',
    keywords: '艺文广场 社团 活动 晚会' },
  { code: 'bld-newlib', name: '新建图书馆', alias: '新图书馆', category: 'lib',
    ...place(494,660,105,48,[506,623],[418,664]), shape: 'rect', floors: 6,
    open: '07:00 - 22:30',
    note: '近年新建的图书馆，靠近祥岛湖，设有报告厅与电子阅览室。',
    service_code: 'library-seat', keywords: '新图书馆 图书馆 自习 报告厅 电子阅览室' },
  { code: 'bld-xueyuan', name: '学苑会馆', alias: '学苑会馆', category: 'service',
    ...place(249,741,72,55,[251,700],[247,790]), shape: 'rect',
    open: '07:00 - 22:30', note: '学术交流与会议场所。',
    keywords: '学苑会馆 会议 交流' },
  { code: 'canteen-south', name: '南食堂', alias: '二食堂 南餐厅', category: 'dining',
    ...place(384,741,43,53,[385,790],[418,742]), shape: 'rect',
    open: '06:30 - 21:00', note: '南部餐饮区，靠近学苑会馆与南侧宿舍。',
    keywords: '食堂 吃饭 南食堂 二食堂 夜宵' },
  { code: 'clinic', name: '校医院', alias: '医务室 卫生所', category: 'service',
    ...place(165,756,49,31,[147,733],[159,790]), shape: 'rect',
    open: '08:00 - 20:00',
    note: '日常门诊、急救与请假用诊断证明开具。夜间急诊拨值班电话。',
    service_code: 'leave-apply', keywords: '医院 医务室 看病 病假 证明 急诊' },

  /* ---------- 西南：宿舍区 ---------- */
  { code: 'dorm-south', name: '学生宿舍南区', alias: '南区宿舍 14号楼 15号楼 16号楼 17号楼 18号楼', category: 'dorm',
    ...place(71,1046,38,189,[45,1027],[99,1027]), shape: 'rect', floors: 6,
    note: '含 14-18 号楼与 35-37 号楼，毗邻西湖与校医院。',
    service_code: 'dorm-repair', keywords: '宿舍 公寓 南区 14号楼 15号楼 住宿 报修' },
  { code: 'express', name: '快递服务中心', alias: '菜鸟驿站 快递站', category: 'service',
    ...place(153,498,57,38,[160,529]), shape: 'rect',
    open: '08:00 - 21:00',
    note: '集中收寄快递，大件可预约送至公寓楼下。',
    service_code: 'express-pickup', keywords: '快递 包裹 驿站 取件' },

  /* ---------- 东南：宿舍与创新创业 ---------- */
  { code: 'dorm-east', name: '学生宿舍东区', alias: '东区宿舍 1号楼 2号楼 3号楼 4号楼 5号楼 6号楼', category: 'dorm',
    ...place(469,830,78,55,[484,790],[418,828]), shape: 'rect',
    note: '含 1-6 号楼，靠近南门与紫荆山南路。',
    service_code: 'dorm-repair', keywords: '宿舍 公寓 东区 1号楼 7号楼 住宿 报修' },
  { code: 'incubator', name: '大学生创新创业孵化园', alias: '孵化园 创业园', category: 'service',
    ...place(44,883,17,86,[45,939],[45,847]), shape: 'rect',
    open: '08:30 - 21:00',
    note: '创新创业学院驻地，入驻团队可享免费工位与导师辅导。',
    service_code: 'startup-incubator', keywords: '创业 孵化园 创新 工位' },

  /* ---------- 南部：林区与运动 ---------- */
  { code: 'wood-xuesong', name: '雪松林', alias: '雪松林', category: 'scenic',
    ...place(334,1009,121,77,[337,1071],[358,959]), shape: 'rect',
    note: '无名湖南侧的大片林地，适合晨读与散步。',
    keywords: '雪松林 林 散步 晨读' },
  { code: 'wood-yinxing', name: '银杏林', alias: '银杏林', category: 'scenic',
    ...place(470,1005,76,90,[470,1071],[524,1008]), shape: 'rect',
    note: '东侧林地，秋季银杏为校园一景。',
    keywords: '银杏林 银杏道 秋天 散步' },
  { code: 'wood-paotong', name: '泡桐林', alias: '泡桐林', category: 'scenic',
    ...place(338,1122,112,69,[337,1071],[351,1181]), shape: 'rect',
    note: '南部林地，毗邻南环路。',
    keywords: '泡桐林 林 散步' },
  { code: 'bld-wanlin', name: '万林大楼', alias: '万林楼', category: 'teach',
    ...place(621,980,39,53,[594,977],[628,939]), shape: 'rect', floors: 5,
    open: '07:00 - 22:00',
    note: '东南侧教学大楼，靠近南门与东侧宿舍区。',
    keywords: '万林 教学楼' },
  { code: 'track-south', name: '南湖运动场', alias: '南湖操场', category: 'sport',
    ...place(114,1199,75,60,[99,1161]), shape: 'rect',
    open: '06:00 - 22:30', note: '南部运动场地，靠近南环路。',
    keywords: '南湖 运动场 操场 运动' },
  { code: 'dorm-south2', name: '综合宿舍区', alias: '综合宿舍 30号楼 31号楼 32号楼 51号楼', category: 'dorm',
    ...place(351,1208,263,29,[351,1181]), shape: 'rect',
    note: '含 30-32 号楼与 51 号楼，位于校园最南端。',
    service_code: 'dorm-repair', keywords: '宿舍 综合宿舍 30号楼 51号楼 住宿' },
  { code: 'bld-siyuan', name: '思源会馆', category: 'service', ...place(236,441,45,51,[201,438],[235,400]) },
  { code: 'wood-pine', name: '松树林', category: 'scenic', ...place(354,487,84,34,[341,513]) },
  { code: 'court', name: '篮球场', category: 'sport', ...place(228,303,57,162,[227,206]), keywords: '篮球 排球 网球' },
  { code: 'court-north', name: '北区篮球场', category: 'sport', ...place(353,152,98,77,[375,206]), keywords:'篮球 运动' },
  { code: 'bld-teach-east', name: '教学楼东区', alias: '教学楼', category: 'teach', ...place(493,353,123,53,[418,351],[483,400]) },
  { code: 'memorial', name: '建校纪念群像', category: 'scenic', ...place(147,550,41,21,[124,567]) },
  { code: 'bridge-ziqiang', name: '自强桥', category: 'scenic', ...place(418,908,17,40,[418,875],[418,939]) },
  { code: 'bridge-yiwen', name: '自立桥', category: 'scenic', ...place(418,675,17,36,[418,664],[418,700]) },
  { code: 'gate-southwest', name: '西南门', category: 'gate', shape:'gate', ...place(38,790,34,20,[28,790],[45,790]) },
  { code: 'gate-six', name: '六门', category: 'gate', shape:'gate', ...place(561,956,30,18,[560,939]) },
  { code: 'dorm-43', name: '学生宿舍43号楼', alias:'43号宿舍', category:'dorm', ...place(468,1106,64,48,[470,1071]), service_code:'dorm-repair' },
  { code: 'dorm-central', name: '学生宿舍7-13号楼', alias:'7号楼 8号楼 9号楼 10号楼 11号楼 12号楼 13号楼', category:'dorm', ...place(342,829,109,49,[343,790],[343,875]) },
  { code: 'dorm-east2', name:'东苑宿舍', category:'dorm', ...place(639,900,72,51,[628,939],[628,862]) },
  { code: 'court-south', name:'南区篮球场', category:'sport', ...place(209,1168,72,34,[218,1131]) },
];

// 湖面仅作景观，轮廓由前端按同一底图绘制。
export const WATERS = [
  ['yiwen','艺文湖',346,664,101,47], ['xiangdao','祥岛湖',497,721,111,91],
  ['xi','西湖',166,928,57,152], ['wuming','无名湖',358,906,305,76],
  ['yinghua','樱花湖',198,1069,47,59],
].map(([id,name,x,y,w,h]) => ({code:`lake-${id}`,name,...place(x,y,w,h)}));
export const BLOCKS = [];

/* ===================== 分类元信息 ===================== */
export const CATEGORY_META = {
  gate:    { label: '校门', hue: 'clay' },
  teach:   { label: '教学', hue: 'iris' },
  lib:     { label: '图书', hue: 'amber' },
  lab:     { label: '实验', hue: 'sage' },
  dorm:    { label: '宿舍', hue: 'sky' },
  dining:  { label: '餐饮', hue: 'rose' },
  sport:   { label: '体育', hue: 'green' },
  admin:   { label: '行政', hue: 'ink' },
  service: { label: '服务', hue: 'violet' },
  scenic:  { label: '景观', hue: 'teal' },
};

// 服务端和静态前端共享图结构，避免更新期间用旧路口绘制新地图。
export const campusGraph = {
  version: GRAPH_VERSION,
  junctions: JUNCTIONS,
  roads: ROADS.map(([a, b, kind, name]) => ({ a, b, kind, name })),
  buildings: BUILDINGS.map(({service_code, ...b}) => ({
    shape: 'rect', floors:null, open:null, note:null, ...b,
    serviceCode:service_code || null, landmark:!!b.landmark,
  })),
  waters: WATERS, blocks: BLOCKS, categories: CATEGORY_META,
};
