const tools = document.querySelector('.journal-tools');
const tabs = [...tools.querySelectorAll('button')];
const search = tools.querySelector('input');
const empty = document.querySelector('.journal-empty');
const more = document.querySelector('.more-stories');
const normalize = text => text.trim().toLowerCase().replaceAll('ё','е');
const stories = [...document.querySelectorAll('#journal-items [data-topic]')].map(link => ({
  link, words: normalize(link.querySelector('h2').textContent + ' ' + link.dataset.topic)
}));
let selected = tabs[0];
let limit = 9;
// Every article is linked in the initial response, even without scripting.
function filter(expand = false) {
  const tokens = normalize(search.value).split(/\s+/);
  const subject = selected === tabs[0] ? '' : selected.textContent;
  let found = 0, firstNew;
  for (const {link,words} of stories) {
    const matches = (!subject || link.dataset.topic === subject) && tokens.every(term => words.includes(term));
    const show = matches && (link.classList.contains('featured') || ++found <= limit);
    if (expand && link.hidden && show) firstNew ??= link;
    link.hidden = !show;
  }
  more.hidden = found <= limit;
  empty.hidden = found > 0 || !stories[0].link.hidden;
  firstNew?.focus({preventScroll:true});
}
const bar = tools.querySelector('.journal-tabs');
const results = document.getElementById('journal-items');
const header = document.getElementById('nav');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function markTab(animate = false) {
  const box = selected.getBoundingClientRect();
  const bounds = bar.getBoundingClientRect();
  const left = box.left - bounds.left + bar.scrollLeft;
  bar.style.setProperty('--tab-x', left + 'px');
  bar.style.setProperty('--tab-width', box.width + 'px');
  if (box.left < bounds.left || box.right > bounds.right) {
    bar.scrollTo({left:left + (box.width - bounds.width) / 2,
      behavior:animate && !reduced.matches ? 'smooth' : 'instant'});
  }
}
function choose(tab, fromTab = false) {
  const returnToResults = fromTab && results.getBoundingClientRect().top < bar.getBoundingClientRect().bottom;
  selected = tab;
  tabs.forEach(t => t.setAttribute('aria-pressed',String(t === tab)));
  limit = 9;
  filter();
  markTab(fromTab);
  if (returnToResults) {
    const top = results.getBoundingClientRect().top + scrollY - header.offsetHeight - bar.offsetHeight - 22;
    window.scrollTo({top, behavior:'instant'});
  }
}
tabs.forEach(t => t.addEventListener('click', () => choose(t, true)));
search.addEventListener('input', () => choose(selected));
empty.querySelector('button').addEventListener('click', () => {
  search.value = '';
  choose(tabs[0]);
  search.focus();
});
more.addEventListener('click', () => {
  limit += 9;
  filter(true);
});
// On narrow screens the search field scrolls away above the pinned topics.
tools.prepend(search);
tools.hidden = false;
filter();
markTab();
document.fonts.ready.then(() => markTab());
new ResizeObserver(() => markTab()).observe(bar);
