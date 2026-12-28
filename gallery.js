import { collection, catalogue } from './collection.js';

const $ = id => document.getElementById(id);
const body = document.body, gallery = $('gallery'), museum = $('museum');
const canvas = $('studio'), stage = $('featured'), dialog = document.querySelector('dialog');
const pins = gallery.querySelector('.annotations'), deck = document.querySelector('.deck');
const {categories, byId, shift, filter, fromURL, path} = catalogue(collection);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
const clamp = (n,min,max) => Math.max(min, Math.min(max,n));
const icon = (id,cls='') => '<svg aria-hidden="true" class="'+cls+'"><use href="#'+id+'"/></svg>';
const label = bike => bike.brand+' '+bike.name;
const address = (page,bikes,mode) => {
  const query = path(page,bikes,mode);
  return location.pathname + (query === '?' ? '' : query);
};
const single = b => address('single',[b]);
const home = b => address('home',[b]);
const caption = document.createElement('div');
caption.id = 'caption';
let page, bikes, current, mode, panels = [], category = '';
let spinning = false, idle = true, transition, pose, last = 0;
let driver, initializing, failed, raf = 0, token = 0;
const viewAt = index => current.views?.[index-1];
const isHome = () => page === 'home';
const active = () => !failed && panels.every(p => p.classList.contains('ready'));

function markExhibit() {
  for (const entry of $('entries').querySelectorAll('.entry')) {
    if (entry.dataset.bike === current.id) entry.setAttribute('aria-current','true');
    else entry.removeAttribute('aria-current');
  }
}
function showIndex(value) {
  category = value;
  for (const button of $('filters').children) button.setAttribute('aria-pressed',String(button.value === category));
  $('entries').replaceChildren(...filter(value).map(b => {
    const li = document.createElement('li');
    li.innerHTML = `<a class="entry" data-route data-bike="${b.id}" href="${single(b)}" style="--accent:${b.accent}">
      <span class="number">${b.stand}</span>
      <span class="onstage">主展台</span>
      <span class="thumb"><img src="${b.image}" width="1152" height="716" loading="lazy" alt=""></span>
      <span class="item"><span>${b.brand} <span>${b.brandCN}</span></span><strong>${b.name}</strong></span>
      <span class="attributes"><span>${b.category}</span><span><s></s>${b.finish}</span></span>
      <span class="visit">${icon('arrow')}</span>
    </a>`;
    return li;
  }));
  markExhibit();
}
function initIndex() {
  for (const name of ['',...categories]) {
    const button = document.createElement('button');
    button.value = name;
    button.textContent = name || '全部';
    button.onclick = () => showIndex(name);
    $('filters').append(button);
  }
  showIndex(category);
}
function selector(b, title, choose) {
  const holder = document.createElement('label');
  holder.className = 'picker';
  holder.innerHTML = title+icon('chev')+'<select aria-label="'+title+'"></select>';
  const select = holder.querySelector('select');
  for (const bike of collection) select.add(new Option(bike.stand+'　'+label(bike),bike.id,false,bike === b));
  select.onchange = () => choose(byId.get(select.value));
  return holder;
}
function navigation() {
  const nav = $('nav');
  if (isHome()) {
    nav.innerHTML = '<a class="here" aria-current="page" href="#top">主展台</a><a href="#collection">'+icon('index')+'馆藏索引</a>';
    return;
  }
  nav.innerHTML = '<a data-route class="return" href="'+home(current)+'">'+icon('next','back')+'回馆</a>';
  if (page === 'compare') {
    nav.innerHTML += '<a data-route href="'+single(current)+'">返回单车</a>';
  } else if (collection.length > 1) {
    nav.append(selector(current,'切换展位',b => navigate(single(b))));
    const compare = document.createElement('a');
    compare.href = address('compare',[current,shift(current,1)]);
    compare.dataset.route = '';
    compare.innerHTML = icon('dual')+'双车对比';
    nav.append(compare);
  }
}
function identify(p,b) {
  p.dataset.bike = b.id;
  const view = p.querySelector('.view');
  const help = isHome() ? '左右拖动或按左右键转动，双击回正' : '方向键旋转，加减缩放，R 回正';
  view.setAttribute('aria-label',label(b)+' 三维展位，'+help);
  view.querySelector('img').alt = label(b)+' 模型渲染图';
}
function prepareHome() {
  identify(stage,current);
  $('featured-number').textContent = '展位 '+current.stand;
  $('featured-category').textContent = current.category;
  $('featured-finish').textContent = current.finish;
  $('featured-finish').parentElement.style.setProperty('--accent', current.accent);
  $('featured-brand').textContent = current.brand;
  $('featured-model').textContent = current.name;
  $('featured-name').setAttribute('aria-label',label(current));
  $('featured-name').href = $('featured-open').href = single(current);
  $('featured-open').setAttribute('aria-label','进入展位 '+current.stand+' '+label(current));
  document.querySelector('.steppers').hidden = collection.length < 2;
  if (!$('filters').childElementCount) {
    initIndex();
    $('progress').replaceChildren(...collection.slice(0,5).map(() => document.createElement('i')));
  } else markExhibit();
  // 只显示当前展位附近的五段，缩短仍有后续展位的一端。
  const ticks = Array.from($('progress').children);
  const index = collection.indexOf(current);
  const start = clamp(index - Math.floor(ticks.length/2),0,collection.length - ticks.length);
  ticks.forEach((tick,i) => {
    const position = start + i;
    tick.dataset.stand = collection[position].stand;
    tick.classList.toggle('lit',position === index);
    tick.classList.toggle('continued',
      (i === 0 && start > 0) || (i === ticks.length-1 && position < collection.length-1));
  });
  return [stage];
}
function archive(b) {
  spin(false);
  $('story').style.setProperty('--accent',b.accent);
  $('story').innerHTML = `<div class="eyebrow">展位 ${b.stand}<i></i>${b.brand} ${b.brandCN}</div>
    <div class="plate"><img src="${b.image}" alt=""></div>
    <h2 id="archive">${b.name}</h2><strong><s></s>${b.category} · ${b.finish}</strong>
    <p>${b.story}</p><aside>三维模型参考实车照片制作。比例、背面和遮挡处为示意。</aside>`;
  dialog.showModal();
}
function buildPanel(b,index) {
  const p = $('display').content.firstElementChild.cloneNode(true);
  p.id = 'stand-'+b.id;
  identify(p,b);
  p.style.setProperty('--accent',b.accent);
  p.querySelector('em').textContent = b.stand;
  p.querySelector('b').textContent = b.brand;
  p.querySelector('.eyebrow span').textContent = b.brandCN;
  p.querySelector('h1').textContent = b.name;
  p.querySelector('.category').textContent = b.category;
  p.querySelector('.finish').textContent = b.finish;
  p.querySelector('.detail').onclick = () => archive(b);
  const enter = p.querySelector('.enter');
  enter.href = single(b);
  enter.setAttribute('aria-label','单独查看 '+label(b));
  if (page === 'compare') {
    if (collection.length > 1) p.querySelector('.id').append(selector(b,'换车',next => {
      const pair = bikes.slice();
      if (next === pair[1-index]) pair[1-index] = b;
      pair[index] = next;
      navigate(address('compare',pair));
    }));
  } else pinsFor(p,b);
  gallery.append(p);
  gestures(p.querySelector('.view'),false,() => {
    if (p.isConnected && page === 'compare') navigate(single(b));
  });
  return p;
}

function markIdle(value) { idle = value; if (!idle) pins.hidden = true }
function pinsFor(p,b) {
  const config = (b.views || []).flatMap((v,i) => v.pin ? [[i+1,...v.pin]] : []);
  p.onframe = (project,w,h) => {
    if (!idle || transition || spinning || mode || page !== 'single' || h < w*.86 || w < 285 || failed || !config.length) {
      pins.hidden = true;
      return;
    }
    const half = gallery.clientHeight - h/2;
    let lines = '', buttons = [];
    for (const [n,name,at,u,sign] of config) {
      const [x,y] = project(...at), bx = u*gallery.clientWidth;
      const by = half+sign*Math.min(h/2-26,w*.407);
      if (Math.abs(by-y) < 45) { pins.hidden = true; return }
      const left = clamp(bx-35,8,gallery.clientWidth-94);
      const btn = document.createElement('button');
      btn.textContent = name;
      btn.style.left = left+'px';
      btn.style.top = by-22+'px';
      btn.setAttribute('aria-label','查看'+name);
      btn.onclick = () => look(n);
      buttons.push(btn);
      const ux = left+8, uy = by-sign*12;
      lines += `<path d="M${ux} ${uy} L${ux} ${y+sign*Math.min(32,Math.abs(y-uy)*.4)} L${x} ${y}"/><circle r="3" cx="${x}" cy="${y}"/>`;
    }
    pins.innerHTML = '<svg aria-hidden="true">'+lines+'</svg>';
    pins.append(...buttons);
    pins.hidden = false;
  };
}

function preset(view) {
  const [tx,ty,tz,x,y,z,mw,mh] = view?.camera || [0,0,0,...(view?.direction || [.195,.10,1]),0,0];
  return {a:Math.atan2(x,z), e:Math.atan2(y,Math.hypot(x,z)), zoom:1, crop:view?.camera ? 1 : 0, tx,ty,tz,mw,mh};
}
function stills() {
  for (const [i,p] of panels.entries()) {
    const img = p.querySelector('img');
    const view = page === 'single' && viewAt(mode);
    const source = view?.image || bikes[i].image;
    if (img.getAttribute('src') !== source) img.src = source;
    const [x,y,size] = view?.still || [50,50,1];
    img.style.transform = 'scale('+size+') translate('+(50-x)+'%,'+(50-y)+'%)';
  }
}
function hints() {
  const hint = failed ? '静态预览' : !active() ? '正在载入三维模型' :
    isHome() ? (coarse.matches ? '左右滑动旋转' : '拖动旋转') :
    page === 'compare' ? '拖动任一辆同步旋转　·　轻点看单车' :
    coarse.matches ? '拖动旋转　·　双指缩放　·　双击回正' : '拖动旋转　·　滚轮缩放　·　双击回正';
  if (isHome()) $('cue').innerHTML = (active() ? icon('turn') : '')+hint;
  else $('status').textContent = hint;
}
let loaded = false;
function draw() {
  if (!raf && loaded && driver && !failed && !document.hidden) raf = requestAnimationFrame(render);
}
function render(now) {
  raf = 0;
  if (!loaded || failed || !driver) return;
  if (transition) {
    const {from,to,start} = transition;
    const t = clamp((now-start)/480,0,1), f = t*t*(3-2*t);
    for (const key in to) pose[key] = from[key]+f*(to[key]-from[key]);
    if (t === 1) { transition = null; pose = {...to} }
  }
  if (spinning) pose.a -= Math.min(50,now-last)*.00036;
  last = now;
  try { driver.frame(panels,pose) } catch { fallback(); return }
  if (active() && !body.dataset.ready) {
    body.dataset.ready = body.dataset.bike;
    canvas.style.visibility = 'visible';
    hints();
  }
  if (transition || spinning) draw();
}
function spin(value){if(value)markIdle(false);
 if(spinning===value)return;
 spinning=value;last=performance.now();
 $('orbit').setAttribute('aria-pressed',String(value));
 $('orbit').querySelector('use').setAttribute('href',value?'#pause':'#play');
 $('orbit').querySelector('span').textContent=value?'暂停环绕':'360° 环绕';
 $('orbit').setAttribute('aria-label',value?'暂停环绕':'自动环绕');
 draw();
}
function interrupt(){markIdle(false);
 spin(false);transition=null;
}
function orbit(dx,dy){
 interrupt();pose.a-=dx*.009;pose.e=clamp(pose.e+dy*.008,-1.49,1.49);draw();
}

function scale(n) {
  interrupt();
  pose.zoom = clamp(pose.zoom*n,.56,3.8);
  body.classList.toggle('focus',!!pose.crop || pose.zoom > 1.02);
  draw();
}
function look(n,animate=true,write=true) {
  interrupt();
  mode = n;
  const view = viewAt(mode);
  const to = preset(view);
  if (animate && !reduce.matches && active()) {
    const from = {...pose};
    from.a = to.a+Math.atan2(Math.sin(from.a-to.a),Math.cos(from.a-to.a));
    if (!to.crop && from.crop) for (const i of ['tx','ty','tz','mw','mh']) to[i] = from[i];
    if (to.crop && !from.crop) for (const i of ['tx','ty','tz','mw','mh']) from[i] = to[i];
    transition = {from,to,start:performance.now()};
  } else pose = to;
  body.classList.toggle('macro',!!to.crop);
  body.classList.toggle('focus',!!to.crop);
  markIdle(n === 0);
  if (to.crop) {
    caption.innerHTML = '<strong>'+view.title+'</strong>'+view.text;
    panels[0].querySelector('.id').append(caption);
  } else caption.remove();
  body.dataset.mode = String(n);
  Array.from($('modes').children).forEach((btn,i) => btn.setAttribute('aria-pressed',String(i === n)));
  stills();
  if (write && !isHome()) history.replaceState(history.state,'',address(page,bikes,mode));
  draw();
}
function reset() { look(0) }
function fallback() {
  interrupt();
  failed = true;
  body.classList.add('static');
  delete body.dataset.ready;
  for (const p of panels) p.classList.remove('ready');
  stills();
  hints();
}
const observer = new ResizeObserver(draw);
async function show(url) {
  const version = ++token;
  const route = fromURL(url);
  const switching = isHome() && route.page === 'home' && current !== route.bikes[0];
  loaded = false;
  interrupt();
  if (dialog.open) dialog.close();
  observer.disconnect();
  ({page,bikes} = route);
  current = bikes[0];
  failed = false;
  delete body.dataset.ready;
  body.dataset.page = page;
  body.dataset.bike = page === 'compare' ? 'all' : current.id;
  body.classList.remove('static','focus','macro');
  body.classList.toggle('compare',page === 'compare');
  body.classList.toggle('home',isHome());
  museum.hidden = !isHome();
  gallery.hidden = deck.hidden = isHome();
  canvas.style.visibility = 'hidden';
  pins.replaceChildren();
  gallery.replaceChildren(pins);
  stage.classList.remove('ready');
  navigation();
  document.title = 'CGONG.SPACE';
  panels = isHome() ? prepareHome() : bikes.map(buildPanel);
  const host = isHome() ? stage : gallery;
  host.append(canvas);
  observer.observe(host);
  for (const p of panels) observer.observe(p.querySelector('.view'));
  const modes = page === 'single' ? ['整车',...(current.views || []).map(v => v.label)] : [];
  $('modes').replaceChildren(...modes.map((name,i) => {
    const btn = document.createElement('button');
    btn.textContent = name;
    btn.onclick = () => look(i);
    return btn;
  }));
  look(route.mode,false,false);
  hints();
  // 同步淡入静态图和画布。加载快慢都不改变展位、灯光和操作区的位置。
  if (switching && !reduce.matches) {
    for (const el of [stage.querySelector('.view'),canvas,$('featured-name')]) {
      el.animate?.([{opacity:.16},{opacity:1}],{duration:240,easing:'ease-out'});
    }
  }
  try {
    if (!window.WebGL2RenderingContext) return fallback();
    initializing ??= import('./engine.js').then(m => m.create(canvas,fallback));
    driver = await initializing;
    if (version !== token || failed) return;
    await driver.select(bikes);
    if (version !== token || failed) return;
    loaded = true;
    draw();
  } catch { if (version === token) fallback() }
}

function gestures(element, stageOnly, tap=()=>{}) {
  const points = new Map();
  const dist = (a,b) => Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  const span = () => Math.max(1,dist(...points.values()));
  let start, drag, multi, prior, timer;
  function cancel() { clearTimeout(timer); prior = null }
  element.addEventListener('pointerdown',e => {
    if (failed || e.button !== 0) return;
    try { element.setPointerCapture(e.pointerId) } catch { return }
    if (!points.size) { start = e; drag = multi = false }
    else { multi = true; cancel() }
    points.set(e.pointerId,e);
  });
  element.addEventListener('pointermove',e => {
    const id = e.pointerId, prev = points.get(id);
    if (!prev || failed) return;
    if (points.size > 1) {
      const d = span();
      points.set(id,e);
      if (!stageOnly && points.size === 2) scale(span()/d);
      return;
    }
    if (!drag && !multi && dist(start,e) < 5) return;
    if (stageOnly && !drag && Math.abs(e.clientY-start.clientY) > Math.abs(e.clientX-start.clientX)) return;
    drag = true;
    cancel();
    points.set(id,e);
    orbit(e.clientX-prev.clientX,stageOnly ? 0 : e.clientY-prev.clientY);
  });
  function end(e) {
    if (!points.delete(e.pointerId)) return;
    if (e.type !== 'pointerup' || multi || drag || dist(start,e) > 6 || e.timeStamp-start.timeStamp > 450) return;
    if (prior && dist(prior,e) < 25 && e.timeStamp-prior.timeStamp < 300) {
      cancel(); reset(); return;
    }
    cancel();
    prior = e;
    timer = setTimeout(() => { prior = null; tap() },300);
  }
  for (const k of ['pointerup','pointercancel','lostpointercapture']) element.addEventListener(k,end);
  if (!stageOnly) element.addEventListener('wheel',e => {
    if (failed) return;
    e.preventDefault();
    cancel();
    const d = e.deltaY*(e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    scale(Math.exp(clamp(-d*.002,-.4,.4)));
  },{passive:false});
}
gestures(stage.querySelector('.view'),true);
$('prev').onclick = () => navigate(home(shift(current,-1)),true);
$('next-bike').onclick = () => navigate(home(shift(current,1)),true);
$('dismiss').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog&&!(e.clientX>=dialog.getBoundingClientRect().left&&e.clientX<=dialog.getBoundingClientRect().right&&e.clientY>=dialog.getBoundingClientRect().top&&e.clientY<=dialog.getBoundingClientRect().bottom))dialog.close()});
$('smaller').onclick=()=>scale(.8);
$('larger').onclick=()=>scale(1.25);

$('orbit').onclick = () => {
  if (viewAt(mode)?.camera) look(0,false);
  if (transition) pose = {...transition.to};
  transition = null;
  spin(!spinning);
};
$('reset').onclick = reset;
addEventListener('keydown',e => {
  if (dialog.open || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT') return;
  if (isHome() && document.activeElement !== stage.querySelector('.view')) return;
  const actions = {
    ArrowLeft: () => orbit(-14,0), ArrowRight: () => orbit(14,0),
    Escape: reset, r: reset, R: reset
  };
  if (!isHome()) Object.assign(actions,{
    ArrowUp: () => orbit(0,12), ArrowDown: () => orbit(0,-12),
    '+': () => scale(1.2), '=': () => scale(1.2), '-': () => scale(1/1.2)
  });
  if (!failed && Object.hasOwn(actions,e.key)) { e.preventDefault(); actions[e.key]() }
});
document.addEventListener('visibilitychange',() => {
  if (!document.hidden) { last = performance.now(); draw() }
});

function navigate(href,replace=false,link=null) {
  const url = new URL(href,location.href);
  if (replace) {
    history.replaceState({scroll:scrollY,category},'',url);
    show(url);
    return;
  }
  // 只在当前历史链中传递索引位置。直接打开单车链接时不带上次浏览状态。
  const origin = isHome() ? {scroll:scrollY,category} : history.state?.origin;
  if (isHome()) history.replaceState(origin,'',location.href);
  let state = null;
  if (link?.classList.contains('return')) state = origin || null;
  else if (link?.classList.contains('entry') || !isHome() && fromURL(url).page !== 'home') {
    if (origin) state = {origin};
  }
  history.pushState(state,'',url);
  restore();
}
document.addEventListener('click',e => {
  const link = e.target.closest('a[data-route]');
  if (!link || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate(link.href,false,link);
});
function restore() {
  const url = new URL(location.href);
  show(url);
  const {scroll:position,category:saved} = history.state || {};
  if (isHome() && saved !== undefined && saved !== category) showIndex(categories.includes(saved) ? saved : '');
  if (isHome() && position != null) window.scrollTo(0,position);
  else if (isHome() && url.hash === '#collection') $('collection').scrollIntoView();
  else window.scrollTo(0,0);
}
history.scrollRestoration = 'manual';
addEventListener('popstate',restore);
restore();
