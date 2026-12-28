import { initNav } from './components/nav.js';
import { binding } from './features/integrations/binding.js';

initNav(document.querySelector('.menu'), document.querySelector('#nav'));
binding.mount(document.querySelector('main'));
