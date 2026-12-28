import { initNav } from './components/nav.js';
import { integrations } from './features/integrations/connect.js';

initNav(document.querySelector('.menu'), document.querySelector('#nav'));
integrations.mount(document.querySelector('main'));
