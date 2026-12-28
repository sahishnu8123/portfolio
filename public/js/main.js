import { initNav } from './components/nav.js';
import { portfolio } from './features/portfolio/portfolio.js';

initNav(document.querySelector('.menu'), document.querySelector('#nav'));
portfolio.mount(document.querySelector('main'));
