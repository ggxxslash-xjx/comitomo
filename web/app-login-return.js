import {languageTag,t} from './locale.js';

document.documentElement.lang=languageTag;
document.querySelector('#return-help').textContent=t('Close this window and return to コミとも on your Home Screen.');
const closeButton=document.querySelector('#return-close');
closeButton.textContent=t('Return to コミとも');
closeButton.addEventListener('click',()=>window.close());
window.close();
