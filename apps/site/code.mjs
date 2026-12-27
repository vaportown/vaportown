// Only the site builder imports grammars. The Worker and browser receive HTML.
import Prism from 'prismjs';
import 'prismjs/components/prism-bash.js';
import 'prismjs/components/prism-json.js';
import 'prismjs/components/prism-powershell.js';
import 'prismjs/components/prism-rust.js';
import 'prismjs/components/prism-toml.js';
import { copyButton, escape } from './layout.mjs';

// Bash's command list omits Vapor, and its option pattern splits --long-names.
const shell = Prism.languages.extend('bash', {
  string: [
    // A quoted JSON here-document is literal input, including its indentation.
    {
      pattern: /(<<\s*)'JSON'\n[\s\S]*?\nJSON(?=\n|$)/,
      lookbehind: true, greedy: true,
      inside: { json: { pattern: /(^'JSON'\n)[\s\S]+(?=\nJSON$)/, lookbehind: true, inside: Prism.languages.json } },
    },
    ...Prism.languages.bash.string,
  ],
  function: [
    { pattern: /(^|[\s;|&])(?:vapor(?:-field|-browser|-grid)?|vapord|trail|claude|codex|agy|cumulus)(?=\s|$)/, lookbehind: true },
    Prism.languages.bash.function,
  ],
  parameter: { pattern: /(^|\s)--?\w[\w.-]*(?=[=\s]|$)/, lookbehind: true },
});
const grammars = new Map([
  ['sh', shell], ['bash', shell], ['toml', Prism.languages.toml],
  ['powershell', Prism.languages.powershell],
  ['rust', Prism.languages.rust], ['json', Prism.languages.json],
]);

// Prism's HTML renderer converts nonbreaking spaces to spaces. Preserve the
// original characters because the Copy button reads the rendered text.
function render(token) {
  if (typeof token === 'string') return escape(token);
  if (Array.isArray(token)) return token.map(render).join('');
  return '<span class="token ' + token.type + '">' + render(token.content) + '</span>';
}

export function code(text, language = 'sh') {
  if (language === 'text prompt') {
    return `<pre class="agent-request"><code class="language-text">${escape(text)}</code>${copyButton('', 'Copy prompt')}</pre>`;
  }
  const grammar = grammars.get(language);
  if (!grammar) return `<pre><code class="language-text">${escape(text)}</code></pre>`;
  // The home page styles each argument of the install command separately.
  const source = Array.isArray(text)
    ? text.map(token => `<span>${escape(token)}</span>`).join(' ')
    : render(Prism.tokenize(text, grammar));
  const copy = grammar === shell || language === 'powershell' || language === 'toml' ? copyButton() : '';
  return `<pre><code class="language-${language}">${source}</code>${copy}</pre>`;
}
