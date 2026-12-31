const $ = id => document.getElementById(id);
const STATUSES = ['done', 'skipped', 'missed'];

const iso = d =>
  `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

const parse = s => new Date(s + 'T00:00');

let db, all = [], day = iso(new Date()), lastToday = day, editing = null;


// ---- storage ----

const req = r => new Promise((ok, no) => {
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

function openDB() {
  const r = indexedDB.open('my-routine', 1);

  r.onupgradeneeded = () =>
    r.result.createObjectStore('routines', {
      keyPath: 'id',
      autoIncrement: true
    });

  return req(r);
}

function write(method, value) {
  return new Promise((ok, no) => {
    const t = db.transaction('routines', 'readwrite');

    t.objectStore('routines')[method](value);

    t.oncomplete = ok;
    t.onabort = () => no(t.error);
  });
}

async function refresh() {
  all = await req(
    db.transaction('routines').objectStore('routines').getAll()
  );

  render();
}

async function save(method, value) {
  try {
    await write(method, value);
    await refresh();
    return true;
  } catch (e) {
    alert('Could not save. Check your phone storage and try again.');
    return false;
  }
}


// ---- view ----

function el(tag, text, cls) {
  const n = document.createElement(tag);

  if (text) n.textContent = text;
  if (cls) n.className = cls;

  return n;
}

function render() {
  const today = iso(new Date());

  const items = all
    .filter(r => r.date === day)
    .sort((a, b) =>
      (a.start || '99:99').localeCompare(b.start || '99:99') ||
      (a.end || '99:99').localeCompare(b.end || '99:99')
    );

  $('dayName').textContent =
    day === today
      ? 'Today'
      : parse(day).toLocaleDateString(undefined, {
          weekday: 'long'
        });

  $('date').value = day;

  const n = s => items.filter(r => r.status === s).length;

  const pct = items.length
    ? Math.round(n('done') / items.length * 100)
    : 0;

  $('pct').textContent = pct + '%';
  $('bar').value = pct;

  $('total').textContent =
    `complete, ${items.length} scheduled`;

  $('counts').replaceChildren(
    ...['done', 'skipped', 'missed', 'pending'].map(s =>
      el('span', `${n(s)} ${s}`)
    )
  );

  const old = all
    .filter(r => r.date < today && r.status === 'pending')
    .sort((a, b) => a.date.localeCompare(b.date));

  $('review').hidden = !old.length;

  $('review').textContent =
    `${old.length} unmarked from earlier days. Review`;

  $('review').onclick = () => {
    day = old[0].date;
    render();
  };

  $('empty').hidden = items.length > 0;

  $('list').replaceChildren(...items.map(card));
}

function card(r) {
  const li = el('li', '', r.status);

  const top = el('div', '', 'top');

  const edit = el('button', 'Edit', 'edit');

  edit.onclick = () => openEditor(r);

  let timeText = 'Anytime';

  if (r.start && r.end) {
    timeText = `${r.start} – ${r.end}`;
  } else if (r.start) {
    timeText = `From ${r.start}`;
  } else if (r.end) {
    timeText = `Until ${r.end}`;
  }

  top.append(
    el('span', timeText, 'time'),
    el('span', `No. ${r.id}, ${r.status}`, 'meta'),
    edit
  );

  const box = el('div', '', 'status');

  STATUSES.forEach(s => {
    const b = el(
      'button',
      s[0].toUpperCase() + s.slice(1),
      s
    );

    b.setAttribute('aria-pressed', r.status === s);

    // Tapping active status again returns task to pending
    b.onclick = () =>
      save('put', {
        ...r,
        status: r.status === s ? 'pending' : s
      });

    box.append(b);
  });

  li.append(
    top,
    el('p', r.name, 'name'),
    box
  );

  return li;
}


// ---- editor ----

const form = $('form');

function openEditor(r) {
  editing = r;

  form.reset();

  $('formTitle').textContent =
    r ? 'Edit routine' : 'Add routine';

  $('error').textContent = '';

  $('del').hidden = !r;

  for (const k of ['name', 'date', 'start', 'end']) {
    form.elements[k].value =
      r ? (r[k] || '') : (k === 'date' ? day : '');
  }

  $('editor').showModal();
}

let busy = false;

form.onsubmit = async e => {
  e.preventDefault();

  if (busy) return;

  const v = Object.fromEntries(new FormData(form));

  v.name = v.name.trim();

  // Empty time fields are stored as empty strings
  v.start = v.start || '';
  v.end = v.end || '';

  let msg = '';

  if (!v.name) {
    msg = 'Enter a task name.';
  }

  // Validate only when BOTH times are provided
  else if (v.start && v.end && v.end <= v.start) {
    msg =
      'End time must be after start time. Split overnight tasks at midnight.';
  }

  // Duplicate detection
  else if (all.some(r =>
    r.id !== editing?.id &&
    r.date === v.date &&
    r.start === v.start &&
    r.name.toLowerCase() === v.name.toLowerCase()
  )) {
    msg = 'This routine already exists at that date and time.';
  }

  if (msg) {
    $('error').textContent = msg;
    return;
  }

  busy = true;

  const record = editing
    ? { ...editing, ...v }
    : { ...v, status: 'pending' };

  day = v.date;

  if (await save('put', record)) {
    $('editor').close();
  }

  busy = false;
};

$('del').onclick = async () => {
  if (
    confirm(`Delete “${editing.name}”?`) &&
    await save('delete', editing.id)
  ) {
    $('editor').close();
  }
};


// ---- appearance ----

const DEFAULTS = {
  theme: 'system',
  accent: '#3458d6'
};

let prefs = { ...DEFAULTS };

try {
  Object.assign(
    prefs,
    JSON.parse(localStorage.getItem('routine-prefs'))
  );
} catch {}

const dark = matchMedia('(prefers-color-scheme: dark)');

function onColor(hex) {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i+2), 16) / 255)
    .map(c =>
      c <= .03928
        ? c / 12.92
        : ((c + .055) / 1.055) ** 2.4
    );

  return .2126*r + .7152*g + .0722*b > .179
    ? '#000000'
    : '#ffffff';
}

function applyPrefs() {
  const root = document.documentElement;

  const theme =
    prefs.theme === 'system'
      ? (dark.matches ? 'dark' : 'light')
      : prefs.theme;

  root.dataset.theme = theme;

  root.style.setProperty('--accent', prefs.accent);
  root.style.setProperty('--on', onColor(prefs.accent));

  document.querySelector('[name=theme-color]').content =
    theme === 'dark' ? '#12161d' : '#f5f6f8';

  $('theme').value = prefs.theme;
  $('accent').value = prefs.accent;
}

function setPrefs(p) {
  Object.assign(prefs, p);

  try {
    localStorage.setItem(
      'routine-prefs',
      JSON.stringify(prefs)
    );
  } catch {}

  applyPrefs();
}

dark.addEventListener('change', applyPrefs);

$('theme').onchange = e =>
  setPrefs({ theme: e.target.value });

$('accent').oninput = e =>
  setPrefs({ accent: e.target.value });

$('reset').onclick = () =>
  setPrefs(DEFAULTS);


// ---- navigation ----

function shift(n) {
  const d = parse(day);

  d.setDate(d.getDate() + n);

  day = iso(d);

  render();
}

$('prev').onclick = () => shift(-1);
$('next').onclick = () => shift(1);

$('today').onclick = () => {
  day = iso(new Date());
  render();
};

$('date').onchange = e => {
  if (e.target.value) {
    day = e.target.value;
    render();
  }
};

$('add').onclick = () => openEditor(null);

$('settingsBtn').onclick = () =>
  $('settings').showModal();

document.querySelectorAll('[data-close]').forEach(b =>
  b.onclick = () => b.closest('dialog').close()
);


// Roll over to new date if app stays open past midnight

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !db) return;

  const now = iso(new Date());

  if (day === lastToday) {
    day = now;
  }

  lastToday = now;

  refresh();
});


// ---- initialization ----

applyPrefs();

openDB()
  .then(d => {
    db = d;
    return refresh();
  })
  .catch(() => {
    $('empty').textContent =
      'Storage is unavailable. Open this app outside private browsing.';

    $('add').disabled = true;
  });

navigator.storage?.persist?.();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}
