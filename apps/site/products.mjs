// These same routes connect the site menu, the manual, and the machine-readable editions.
export const products = [
  { name: 'Vapor', path: '/', guide: '/docs', purpose: 'Run coding agents in Rex', os: 'macOS, Linux', repo: 'vapor' },
  { name: 'Vapor Browser', path: '/browser', guide: '/docs/vapor-browser', purpose: 'Share a signed-in tab with an agent', os: 'macOS', repo: 'vapor-browser', action: 'Download' },
  { name: 'Vapor Field', path: '/field', guide: '/docs/field', action: 'Use Field', setup: '#vapor', purpose: 'Coordinate work across Git worktrees', os: 'macOS, Linux', repo: 'vapor' },
  { name: 'Vapor Trail', path: '/trail', guide: '/docs/trail', purpose: 'Check token usage and API costs', os: 'macOS, Linux, Windows', repo: 'vapor-trail', setup: '#start', mit: true },
  { name: 'Vapor Grid', path: '/grid', guide: '/docs/grid', purpose: 'Queue commands across terminals', os: 'macOS, Linux, Windows', repo: 'vapor-grid', mit: true },
];

export function manualLinks(path) {
  return products.map(({ name, guide }) =>
    `<a href="${guide}"${guide === path ? ' aria-current="page"' : ''}>${name.replace('Vapor ', '')}</a>`
  ).join('\n');
}
