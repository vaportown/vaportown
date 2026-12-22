// The home page. Owner: the lane `home`.
import { header } from '../layout.mjs';

export default {
  path: '/',
  title: 'Vapor: run Claude Code, Codex, and Antigravity from one prompt',
  description: 'Type a prompt, pick a model, and Vapor opens the session in a Rex pane. See which agents wait for you and when your usage runs out.',
  full: true,
  body: `${header('/')}<div class="column"><h1>Run Claude Code, Codex, and Antigravity from one prompt</h1><p id="install"><code>curl -fsSL https://vapor.town/install.sh | sh</code></p></div>`,
};
