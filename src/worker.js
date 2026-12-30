// Sirve web/ tal cual. Solo el video pasa por aca, para responder por partes (Safari lo exige).
export default {
  async fetch(request, env) {
    const range = request.headers.get("Range");
    const url = new URL(request.url);
    if (!url.pathname.endsWith(".mp4") || request.method !== "GET") return env.ASSETS.fetch(request);
    const res = await env.ASSETS.fetch(new Request(url));
    const headers = new Headers(res.headers);
    headers.set("Accept-Ranges", "bytes");
    const m = range && res.status === 200 && /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1] && !m[2])) return new Response(res.body, { status: res.status, headers });
    const data = await res.arrayBuffer();
    const size = data.byteLength;
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(data.slice(start, end + 1), { status: 206, headers });
  }
};
