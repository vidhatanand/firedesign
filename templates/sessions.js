import { content, data, nav, overlays } from '../fire/fire.js';

const states = document.getElementById('session-states');
const filter = document.getElementById('session-filter');
const table = document.getElementById('sessions');
const asked = new URLSearchParams(location.search).get('state');
const rows = [...table.querySelectorAll('[data-owner]')];
// The filtered specimen starts with only sessions signed in by someone else.
const available = asked === 'filtered' ? rows.filter((row) => row.dataset.owner === 'other') : rows;

function showSessions(value) {
  const visible = available.filter((row) => value === 'all' || row.dataset.owner === value);
  for (const row of rows) {
    row.hidden = !visible.includes(row);
    if (row.hidden && row.hasAttribute('data-expanded')) {
      data.closeConfirmRow(row.nextElementSibling.querySelector('.fd-confirm-row'), { focus: false });
    }
  }
  content.setState(states, visible.length ? 'ready' : 'filtered');
}

filter.addEventListener('fd:change', (event) => showSessions(event.detail.value));
if (asked === 'filtered') {
  nav.selectSegment(filter.querySelector('[data-value="mine"]'), { silent: true });
  showSessions('mine');
} else if (['loading', 'empty', 'error'].includes(asked)) {
  content.setState(states, asked);
}

document.getElementById('sessions-retry').addEventListener('click', () => {
  content.setState(states, 'loading');
  setTimeout(() => {
    showSessions('all');
    filter.querySelector('[data-value="all"]').focus();
  }, 600);
});

table.addEventListener('fd:confirm', (event) => {
  const question = event.target;
  const { row, trigger } = event.detail;
  event.preventDefault();
  const controls = [...filter.querySelectorAll('button'), ...table.querySelectorAll('[data-fd-menu]')];
  controls.forEach((control) => { control.disabled = true; });
  setTimeout(() => {
    controls.forEach((control) => { control.disabled = false; });
    data.closeConfirmRow(question, { focus: 'next' });
    trigger.remove();
    row.querySelector('[data-signed-out]').hidden = false;
    row.querySelector('time').replaceWith('—');
    overlays.toast({ title: 'Device signed out', description: `${row.querySelector('[data-device]').textContent} was signed out of Ember.`, tone: 'success' });
  }, 600);
});
