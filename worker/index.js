import { api } from './api.js';
import { assets } from './assets.js';

export default {
  async fetch(request, env, context) {
    const {pathname} = new URL(request.url);
    if (pathname.startsWith('/api/')) return api(request,env,pathname,context);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null,{status:405});
    const asset = assets[pathname];
    if (!asset) return new Response('Not found',{status:404});
    const [type,content] = asset;
    let body=null;
    if (request.method==='GET') body=type==='image/png'?Uint8Array.from(atob(content),byte=>byte.charCodeAt(0)):content;
    return new Response(body,{headers:{
      'Content-Type':type, 'Cache-Control':'no-cache','Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data: https://pbs.twimg.com; connect-src 'self' https://pbs.twimg.com; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com"
    }});
  }
};
