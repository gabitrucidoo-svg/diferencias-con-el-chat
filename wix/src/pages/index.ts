import html from '../pagina.html?raw';
export const GET = () => new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
