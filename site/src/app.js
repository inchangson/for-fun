import { lockTitle, lockHint } from './lock-copy.js';
import './styles.css';
import { lock, unlock, isUnlocked, getDocument, subscribe } from './privacy.js';
import { safeURL } from './crypto.js';
const $ = s => document.querySelector(s);
const main = $('#main'), dialog = $('#unlock-dialog'), input = $('#password');
let attempt = 0;
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function resetForm() {
  input.value = ''; $('#unlock-submit').disabled = false; $('#unlock-error').textContent = '';
}
function cancel() { attempt++; lock(); resetForm(); if(dialog.open) dialog.close(); }
function openDialog() { resetForm(); if(!dialog.open) dialog.showModal(); input.focus(); }
function routeLink(page, label, style) {
  const link = node('a', label, style);
  link.href = '#/' + page.id;
  return link;
}
function externalLink(label, url, style) {
  const link = node('a', label + ' ↗', style);
  link.href = safeURL(url);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.referrerPolicy = 'no-referrer';
  return link;
}

// Only opaque, short-lived blob URLs reach the DOM.
const imageURLs = new Map();
function picture(record) {
  if (!imageURLs.has(record.id)) {
    const binary = atob(record.bytes);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    imageURLs.set(record.id, URL.createObjectURL(new Blob([bytes], {type:'image/webp'})));
  }
  const img = node('img');
  img.alt = '';
  img.src = imageURLs.get(record.id);
  img.addEventListener('error', () => {
    const parent = img.parentElement;
    if (parent?.matches('.map-preview, .venue-photo')) parent.remove();
    else {
      parent?.classList.remove('illustrated');
      img.remove();
    }
  }, {once:true});
  return img;
}
function credit(record) {
  const line = node('div', undefined, 'credit');
  line.append(node('span', record.caption));
  line.append(record.source ? externalLink(record.credit, record.source) : node('span',record.credit));
  return line;
}
function showMap(record) {
  const modal = node('dialog', undefined, 'atlas');
  const toolbar = node('div', undefined, 'atlas-tools');
  const zoom = node('button','확대');
  const close = node('button','닫기');
  const off = node('button',$('#toggle-state').textContent);
  const viewport = node('div',undefined,'atlas-view');
  viewport.tabIndex = 0;
  viewport.append(picture(record));
  zoom.onclick = () => {
    const large = viewport.classList.toggle('large');
    zoom.textContent = large ? '화면에 맞추기' : '확대';
  };
  close.onclick = () => modal.close();
  off.onclick = cancel;
  toolbar.append(zoom,off,close);
  modal.append(toolbar, viewport, credit(record));
  modal.addEventListener('close', () => modal.remove(), {once:true});
  main.append(modal);
  modal.showModal();
}
function mapPreview(record) {
  const figure = node('figure',undefined,'map-figure');
  const button = node('button',undefined,'map-preview');
  button.append(picture(record),node('span','확대 ⤢'));
  button.onclick = () => showMap(record);
  figure.append(button,credit(record));
  return figure;
}
function addFilters(article, page) {
  const search = node('input');
  search.type = 'search';
  search.autocomplete = 'off';
  search.placeholder = '장소 검색';
  search.setAttribute('aria-label', search.placeholder);
  const select = node('select');
  select.setAttribute('aria-label','분류');
  const records = page.sections.flatMap(section => section.items);
  for (const name of new Set(['전체', ...records.map(item => item.eyebrow)])) {
    select.append(node('option', name));
  }
  const status = node('output');
  const bar = node('div', undefined, 'filters');
  bar.append(search, select, status);
  article.querySelector('.hero').after(bar);
  function filter() {
    let count = 0;
    const query = search.value.trim().toLowerCase();
    article.querySelectorAll('.document-section').forEach((section, index) => {
      let visible = false;
      section.querySelectorAll('.card').forEach((card, i) => {
        const group = page.sections[index];
        const item = group.items[i];
        card.hidden = (select.selectedIndex > 0 && item.eyebrow !== select.value)
          || !(group.title + ' ' + item.title).toLowerCase().includes(query);
        if (!card.hidden) { visible = true; count++; }
      });
      section.hidden = !visible;
    });
    status.textContent = count + '곳';
  }
  search.addEventListener('input', filter);
  select.addEventListener('change', filter);
  filter();
}
function render() {
  main.querySelector('dialog')?.close();
  main.replaceChildren(); $('#navigation').replaceChildren();
  imageURLs.forEach(url => URL.revokeObjectURL(url));
  imageURLs.clear();
  const doc = getDocument();
  $('#privacy-toggle').setAttribute('aria-checked', String(!!doc));
  $('#toggle-state').textContent = doc ? 'ON · 잠그기' : 'OFF';
  $('#navigation').hidden = !doc;
  $('#brand-label').textContent = doc ? doc.title : 'PRIVATE DOCUMENT';
  // Keep browser title generic: decrypted titles must not enter browser history.
  if (!doc) {
    const screen = node('section', undefined, 'locked-screen');
    screen.append(node('p','ENCRYPTED / PRIVATE ACCESS','eyebrow'),node('div','↗','lock-art'),node('h1',lockTitle),node('p',lockHint,'lock-hint'),node('p','비밀번호를 입력하면 전체 자료를 볼 수 있습니다.','locked-description'));
    const button = node('button','자료 열기 ↗','primary'); button.addEventListener('click',openDialog);
    screen.append(button,node('p','열람은 이 탭에서만 유지됩니다.','lock-note')); main.append(screen); return;
  }
  const id = location.hash.slice(2);
  const days = doc.pages.filter(p => p.layout === 'timeline');
  const page = doc.pages.find(x => x.id === id || x.sections.some(s => s.items.some(i => i.id === id))) || doc.pages[0];
  for (const p of doc.pages) {
    const a = node('a', p.label);
    a.href = '#/' + p.id;
    if (p === page) a.setAttribute('aria-current','page');
    $('#navigation').append(a);
  }
  const article = node('article', undefined, 'document ' + (page.layout || ''));
  const hero = node('section', undefined, 'hero');
  const strap = node('div',undefined,'strap'); strap.append(node('span',page.kicker),node('span',page.layout === 'timeline' ? page.label : doc.subtitle));
  hero.append(strap,node('h1',page.title),node('p',page.intro,'intro')); article.append(hero);
  const home = doc.pages[0];
  const media = new Map(doc.media?.map(m => [m.id,m]));
  const used = new Set();
  function attach(parent, id) {
    if (!id) return;
    used.add(id);
    parent.classList.add('illustrated');
    parent.prepend(picture(media.get(id)));
  }
  attach(hero,page.photo);
  if (page === home && days.length) {
    article.classList.add('cover');
    const chapters = node('div', undefined, 'chapters');
    days.forEach((day,index) => {
      const link = routeLink(day, '', 'chapter');
      attach(link,day.photo);
      link.append(node('strong', String(index+1).padStart(2,'0')), node('b', day.label),
        node('h2',day.title + ' ↗'), node('p',day.intro));
      chapters.append(link);
    });
    article.append(chapters);
  }

  for (const [index,section] of page.sections.entries()) {
    if (page === home && days.length && !section.items.length) {
      if (section.body) article.append(node('p',section.body,'section-body'));
      continue;
    }
    const block = node('section',undefined,'document-section');
    const heading = node('div',undefined,'section-heading'); heading.append(node('span',String(index+1).padStart(2,'0'),'section-number'),node('h2',section.title));
    if (page.layout === 'timeline') {
      const aside = node('aside');
      aside.append(node('h2', section.title));
      if (section.body) aside.append(node('p', section.body));
      if (!index) for (const key of page.maps || []) aside.append(mapPreview(media.get(key)));
      block.append(aside);
    } else block.append(heading,node('p',section.body,'section-body'));
    const grid = node('div',undefined,section.items.length===3 ? 'cards three' : 'cards');
    for (const item of section.items) {
      const card = node('article',undefined,'card');
      if(item.id) card.id = item.id;
      if (item.photo) {
        const frame = node('div',undefined,'venue-photo');
        attach(frame,item.photo);
        card.append(frame);
      }
      if(item.time) card.append(node('p',item.time,'item-time'));
      if(item.rating) {
        card.classList.add('recommended');
        const rating = node('span','★'.repeat(item.rating),'rating');
        rating.setAttribute('aria-label',`${page.ratingLabel || ''} ${item.rating}/3`);
        card.append(rating);
      }
      if(item.eyebrow) card.append(node('p',item.eyebrow,'eyebrow'));
      card.append(node('h3',item.title));
      if(item.meta) card.append(node('p',item.meta,'byline'));
      if(page.summaryLabel && item.id) card.append(node('p',page.summaryLabel,'summary-label'));
      const lines = node('div',undefined,'summary-lines');
      for (const line of item.lines) lines.append(node('p',line));
      card.append(lines);
      for(const ref of item.refs || []) {
        const a = node('a',ref.label + ' →','related-link'); a.href='#/'+ref.target;card.append(a);
      }
      for (const link of item.links) {
        const url = safeURL(link.url); if (!url) continue;
        card.append(externalLink(link.label,url,'source-link'));
      }
      grid.append(card);
    }
    block.append(grid); article.append(block);
  }
  if (page.layout === 'mapping') addFilters(article,page);
  if (used.size) {
    const sources = node('details', undefined, 'credits');
    sources.append(node('summary','사진 출처'));
    for (const key of used) sources.append(credit(media.get(key)));
    article.append(sources);
  }
  const pager = node('nav', undefined, 'pager');
  const position = days.indexOf(page);
  if (position > 0) pager.append(routeLink(days[position-1], '← ' + days[position-1].label));
  if (page !== home) pager.append(routeLink(home, home.label));
  const next = position >= 0 ? days[position+1] : page === home && days[0];
  if (next) pager.append(routeLink(next, next.label + ' →'));
  article.append(pager);
  main.append(article);
  if(page.sections.some(s => s.items.some(item => item.id === id))) {
    const target = document.getElementById(id);
    if(target) { target.tabIndex=-1;target.classList.add('selected');target.focus({preventScroll:true});target.scrollIntoView({block:'center'}); }
  }
}
subscribe(render);
$('#privacy-toggle').addEventListener('click',()=>{if(isUnlocked()||dialog.open) cancel(); else openDialog();});
$('#dialog-close').addEventListener('click',cancel);
dialog.addEventListener('cancel',event=>{event.preventDefault();cancel();});
dialog.addEventListener('close',()=>{input.value=''; if(!isUnlocked()){attempt++;lock();}});
$('#unlock-form').addEventListener('submit',async event=>{
  event.preventDefault(); const current=++attempt;
  let password=input.value; input.value=''; $('#unlock-error').textContent=''; $('#unlock-submit').disabled=true;
  try {
    if (location.hash) history.replaceState(null,'',location.pathname + location.search);
    const pending=unlock(password); password=null;
    const ok=await pending;
    if(current!==attempt) return;
    if(ok){dialog.close();main.focus({preventScroll:true});window.scrollTo(0,0);}
  } catch {
    if(current===attempt) { lock(); $('#unlock-error').textContent='자료를 열 수 없습니다. 비밀번호와 파일을 확인해 주세요.'; input.focus(); }
  } finally {password=null;if(current===attempt) $('#unlock-submit').disabled=false;}
});
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render();});
window.addEventListener('pagehide',cancel);
window.addEventListener('pageshow',event=>{if(event.persisted) cancel();});
render();
