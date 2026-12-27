// 顺序决定主展台的起点和前后顺序。展位号与网址标识各自保持唯一。
export const collection = [
  {
    id: 'atx', stand: '01', brand: 'GIANT', brandCN: '捷安特', name: 'ATX 660',
    category: '山地车', finish: '白红涂装', accent: '#ef5259',
    model: './atx.glb', image: './atx.webp', centerY: .506, wheelbase: 1.062,
    story: '红色 GIANT 字标沿白色下管延伸。前叉肩的金色、座管上的绕锁和前轮的黄色反光片，都来自这辆车的实拍细节。',
    views: [
      { label: '车架', title: '车架涂装', text: '白色下管上是红色 GIANT 字标。沿上管向后看，可以找到 ATX 660 的红黑拉花。',
        camera: [.056,.62,0, .1,.1,1, 1.17,.76], still: [48,39,1.85] },
      { label: '前叉', title: '避震前叉', text: '金色叉肩下方是黑色叉腿。轻轻转动车头，还可以看到前轮的黄色反光片。',
        camera: [.444,.63,0, .67,.14,1, .88,.87], still: [72,39,2.1],
        pin: ['避震前叉',[.425,.666,.06],.84,-1] },
      { label: '传动', title: '后轮传动', text: '沿链条从牙盘看到后轮，换个角度看后拨和脚踏的位置。',
        camera: [-.287,.272,0, -.18,.17,1, .89,.60], still: [35,69,2.1],
        pin: ['传动系统',[-.095,.269,.058],.28,1] }
    ]
  },
  {
    id: 'sr3', stand: '02', brand: 'CAMP', brandCN: '坎普', name: 'SR3',
    category: '公路车', finish: '白色油碟版', accent: '#303d4a',
    model: './sr3.glb', image: './sr3.webp', centerY: .477, wheelbase: .991,
    story: '白色车架搭配黑色弯把和深框轮组。转到实拍侧，可以看到前后液压碟刹、下管水壶架和上管的小黄贴。',
    views: [
      { label: '前碟刹', title: '前轮液压碟刹', text: '银色碟片位于前轮中心，黑色卡钳固定在白色前叉内侧。',
        camera: [.476,.363,-.045, .31,.18,-1, .49,.46], image: './sr3-disc.webp', still: [25,61,3.5],
        pin: ['前碟刹',[.495,.345,-.042],.865,-1] },
      { label: '后碟刹', title: '后轮液压碟刹', text: '看后轮中心的银色碟片，卡钳藏在后下叉和后上叉之间。',
        camera: [-.47,.359,-.05, -.29,.17,-1, .48,.44], image: './sr3-disc.webp', still: [75,61,3.5],
        pin: ['后碟刹',[-.494,.342,-.042],.155,1] },
      { label: '传动', title: '传动系统', text: '从传动侧看牙盘、链条和后拨，脚踏外沿还带着反光片。',
        camera: [-.27,.275,.054, .09,.22,1, .83,.52], still: [36,69,2.2] },
      { label: '实拍侧', side: 'disc', direction: [-.11,.24,-1], image: './sr3-disc.webp' }
    ]
  }
];

export function catalogue(records) {
  const byId = new Map(records.map(b => [b.id, b]));
  const categories = [...new Set(records.map(b => b.category))];
  const shift = (bike, delta) => records[(records.indexOf(bike) + delta + records.length) % records.length];
  const filter = category => records.filter(b => !category || b.category === category);

  function fromURL(url) {
    const q = url.searchParams, id = q.get('bike') || url.hash.slice(1);
    if (id === 'all' && records.length > 1) {
      const left = byId.get(q.get('left')) || records[0];
      const right = byId.get(q.get('right'));
      return { page: 'compare', bikes: [left, right && right !== left ? right : shift(left, 1)], mode: 0 };
    }
    const bike = byId.get(id);
    if (!bike) return { page: 'home', bikes: [byId.get(q.get('focus')) || records[0]], mode: 0 };
    const views = bike.views || [];
    let n = q.has('side') ? views.findIndex(v => v.side === q.get('side')) + 1 : Number(q.get('view'));
    return { page: 'single', bikes: [bike], mode: Number.isInteger(n) && views[n-1] ? n : 0 };
  }
  function path(page, bikes, mode=0) {
    const [first, second] = bikes;
    const q = new URLSearchParams();
    if (page === 'home') {
      if (first !== records[0]) q.set('focus', first.id);
    } else if (page === 'compare') {
      q.set('bike', 'all');
      if (first !== records[0] || second !== records[1]) {
        q.set('left', first.id);
        q.set('right', second.id);
      }
    } else {
      q.set('bike', first.id);
      const view = first.views?.[mode-1];
      if (view?.side) q.set('side', view.side);
      else if (view) q.set('view', mode);
    }
    return '?' + q.toString();
  }
  return { categories, byId, shift, filter, fromURL, path };
}
