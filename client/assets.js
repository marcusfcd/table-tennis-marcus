// Loads game assets from /assets (hosted build) or from an embedded table (single-file build).
const E = () => globalThis.__EMBED__;
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const assets = {
  async json(n) { if (E()) return E()[n]; return (await fetch('assets/' + n)).json(); },
  async bin(n) { if (E()) return b64(E()[n]).buffer; return (await fetch('assets/' + n)).arrayBuffer(); },
  img(n) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = E() ? `data:image/${n.endsWith('webp') ? 'webp' : 'jpeg'};base64,` + E()[n] : 'assets/' + n; }); },
};
