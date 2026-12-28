import { initNav } from './components/nav.js';
import { account } from './features/auth/account.js';

initNav(document.querySelector('.menu'), document.querySelector('#nav'));
account.mount(document.querySelector('main'));
