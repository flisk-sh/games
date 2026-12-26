// The address search engines should keep for a page, or '' for a page that is only for this visitor or does not exist.
// The server sends the same HTML for every path, so the page says it itself (app.js), after it knows the game.
export const canonicalOf = (path, game) => {
  if (game) return `https://games.flisk.si/play/${game.id}`;
  return path === '/' || path === '/how' ? `https://games.flisk.si${path}` : '';
};
