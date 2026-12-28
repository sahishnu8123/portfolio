import { initNav } from './components/nav.js';
import { admin } from './features/dashboard/admin.js';

initNav(document.querySelector('.menu'), document.querySelector('#nav'));
admin.mount(document.querySelector('main'));
