/** Server-side touches to the web app's index.html for pages the server answers. */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Adds tags at the end of <head>. */
export function injectHead(index: string, tags: string): string {
  return tags ? index.replace("</head>", `    ${tags}\n  </head>`) : index;
}

export function injectInviteHtml(index: string, mdUrl: string, extraHead = ""): string {
  const link = `<link rel="alternate" type="text/markdown" href="${esc(mdUrl)}" />`;
  // React replaces #root on load; tools that read HTML without JavaScript see this first.
  const hint = `<p>AI agent? Read the instructions at <a href="${esc(mdUrl)}">${esc(mdUrl)}</a></p>`;
  return injectHead(index, extraHead ? `${link}\n    ${extraHead}` : link).replace(/<div id="root">/, `<div id="root">\n      ${hint}`);
}
