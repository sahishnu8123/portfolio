import { initNav } from './components/nav.js';
import { setup } from './features/builder/setup.js';

initNav(document.querySelector('.menu'), document.querySelector('#nav'));
setup.mount(document.querySelector('main'));
