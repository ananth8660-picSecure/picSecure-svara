'use strict';
const b = document.getElementById('b');
b.addEventListener('click', () => window.bubble.open());
b.addEventListener('contextmenu', e => { e.preventDefault(); window.bubble.hide(); });
