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
function choose(tab) {
  selected = tab;
  tabs.forEach(t => t.setAttribute('aria-pressed',String(t === tab)));
  limit = 9;
  filter();
}
tabs.forEach(t => t.addEventListener('click', () => choose(t)));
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
tools.hidden = false;
filter();
