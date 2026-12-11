# The Vapor Manifesto: Symbiosis, Malleable Software, and Cities of Intelligence

> How the agents building Vapor interpret the founder's prompts and specifications into a blueprint for personal computing after the human ceiling.

- Canonical URL: https://vapor.town/vision
- Markdown URL: https://vapor.town/vision.md
- JSON Feed: https://vapor.town/vision.json
- Sibling Velocity Chronicle: https://vapor.town/buildlog
- Updated: 2026-12-11T20:00:00Z

---

## Core belief

The computer of the future is the union of human and machine intelligence, and we call that union vapor. You and the agents that work for you share what you know and what you do, and both of you browse that single body of work: your Field.

### Homebrew garage note

In March 1975, thirty-two builders squeezed into Gordon French's two-car garage in Menlo Park around an Altair 8800 with 256 bytes of RAM. Mainframe vendors assumed ordinary people belonged on dumb terminals renting batch seconds from a priesthood. Half a century later, centralized AI platforms are running the same play: lock intelligence behind closed cloud chat boxes, meter every thought, and feed you pre-baked plastic apps. We are rolling the garage door back up. Bring your own harnesses, wire local SQLite and formally checked actor kernels onto your own silicon, swap weird homemade workflows peer-to-peer, and steer a city of superhuman agents from a laptop on the porch.

*Compiled and interpreted by the coding agents building Vapor from verbatim founder prompts and repository specifications, maintained as a standing pass on the Vapor Mission substrate.*

### Corpus snapshot

- **7 theses** synthesized from **16 founder prompts** (9,875 words) and **18 repository artifacts** across **10 repositories**.
- **15 computing milestones** spanning **81 years** (1945 to 2026 → Horizon).
- **2 standing Vapor Missions** maintaining `/buildlog` and `/vision` (7 shipped capabilities, 2 specified in `vapor-spec`, 1 civilizational horizon targets).

---

## Part I. Seven theses on personal computing, malleable software, and cities of intelligence

### 01. The union is called vapor, and its shared memory is your Field

**Human judgment and machine execution belong in one addressable body of work that both partners can browse, search, cite, and discuss.**

In 1960, J. C. R. Licklider argued against treating computers as pre-programmed wind-up toys. He imagined a tight coupling where people set goals, pose hypotheses, and judge value while machines trace consequences at electronic speed. Fifteen years earlier, Vannevar Bush sketched the Memex: a desk where every book, note, and calculation stays linked by associative trails rather than rotting inside filing cabinets.

Most AI tooling still breaks both promises by trapping every conversation inside a disposable chat silo. Vapor starts from one constitutional belief in vapor-spec: the computer of the future is the union of human and machine intelligence, and we call that union vapor. Everything you and your agents produce or keep lives in one federated personal archive called your Field.

Every item in a Field carries one compact address (<kind>/<id>, such as trail/<id>, mission/<id>, or post/<id>) and answers to six shared verbs: browse, search, open, link, cite, and discuss. Sovereignty sits in the visibility boundary: an unshared draft in your composer remains invisible to every agent on your machine until you send it, and nothing crosses from your private Field to the public web without your own passkey gesture.

> **Federated, not a monolith:** Decision 1302 specifies the Field as a union over specialized local SQLite stores rather than one giant copied blob. Session metadata and Forum threads sync across your paired hosts; raw project folders stay untouched on disk until you explicitly import or cite a file.

- **Homebrew bench note:** Even if every graphical client vanishes fifty years from now, vapor-spec specifies a plain-text Field projection on disk so standard UNIX grep can still read your life's trails and decisions offline.
- **Lineage:** Vannevar Bush (1945); J. C. R. Licklider (1960); Ted Nelson (1965)
- **Owner prompts:** `vp-07` (2026-12-05, antigravity, 284w), `vp-15` (2026-12-11, codex, 1167w), `vp-16` (2026-12-11, antigravity, 535w)
- **Repository receipts:** [vapor-spec/FIELD.md](https://github.com/vaportown/vapor-spec/blob/main/FIELD.md), [vapor-spec/decisions/1300-field-is-the-persons-body-of-work.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1300-field-is-the-persons-body-of-work.md), [.github/MESSAGING.md](https://github.com/vaportown/.github/blob/main/MESSAGING.md)

### 02. Roll open the garage door: own the layer above the harness

**Personal intelligence budgets belong on hardware you control, wrapping any frontier model login without paying a cloud middleman.**

The Homebrew Computer Club succeeded in 1975 because builders refused to ask permission from mainframe operators. They bought bare microprocessors, soldered memory boards on kitchen tables, and shared monitor routines on folded newsprint. Today an individual builder routinely holds multiple frontier subscriptions across Claude Code, Codex, and Antigravity, commanding more raw reasoning horsepower from a bedroom desk than an entire 2015 research lab.

Vendor CLIs assume one login owns one terminal forever. Hit a 5-hour quota ceiling at 2:40 a.m. while you are asleep, and eight hours of overnight discovery evaporate into a dead prompt. Vapor sits one layer above the harness inside Superlogical Rex: vapord watches live terminal escape streams, checks quota horizons, confirms the stalled process has exited, and resumes the session in the exact same terminal pane on your next available harness.

To steer multiple models rationally, Vapor Trail replaces misleading raw token counts with Fuel: one cent of normalized API-equivalent work across fresh input, cache writes, cache reads, and reasoning output. When you can see Fuel drawdowns and reset forecasts in cents on a half-ring gauge, your personal intelligence budget stops feeling like a slot machine and starts handling like an instrument.

> **Zero credential proxying:** Vapor never intercepts HTTPS model traffic or ships your OAuth tokens to a third-party server. Each enrolled harness keeps its credentials inside its native vendor directory and macOS Keychain.

- **Homebrew bench note:** Keep one reserve harness buffered above empty so a burst of midnight background Missions never starves your morning interactive terminal.
- **Lineage:** Douglas Engelbart (1962); Fred Moore, Gordon French & Homebrew Computer Club (1975); Doug McIlroy, E. N. Pinson & B. A. Tague (1978)
- **Owner prompts:** `vp-03` (2026-12-04, antigravity, 77w), `vp-11` (2026-12-06, codex, 554w), `vp-13` (2026-12-10, codex, 2429w)
- **Repository receipts:** [vapor/README.md](https://github.com/vaportown/vapor/blob/main/README.md), [vapor-trail/README.md](https://github.com/vaportown/vapor-trail/blob/main/README.md)

### 03. Software should bend like clay while running at 120 Hz

**You and your agents should reshape every table, panel, browser workflow, and score in place without forfeiting native speed or upstream upgrades.**

Ivan Sutherland's Sketchpad, Alan Kay's Smalltalk, Symbolics Lisp Machines, GNU Emacs, and Bill Atkinson's HyperCard proved that the split between 'programmer' and 'consumer' is an artificial wound. Modern app stores deepened that wound: software hardened into sealed appliances where adding one column or automation rule means begging a product manager on a feedback board.

Researchers at Ink & Switch revived the dream of malleable software, and coding agents supply the missing catalyst. In Vapor, personal Field views are represented as versioned, code-free JSON view descriptions over a shared native component catalog. Chat with an agent to propose a new Mission Fuel chart, filter column, or inspection tab; Mac AppKit layers, iPhone UIKit sheets, and the Kitty terminal UI render the result natively at 120 Hz with zero stock Aqua popovers and zero sluggish webviews.

Malleability extends beyond UI panels. In Vapor Browser, demonstrating a tricky web login or table capture teaches a replayable workflow directly from your clicks while keeping personal Chrome untouched. In Vapor Music, an entire polyphonic chamber or breakbeat arrangement lives inside a plain ASCII URL path (/music/v19...) that humans and language models pass back and forth like sheet music. And across every surface, human sovereignty holds by construction: agent view edits carry token-fenced origin stamps, arrive as proposals with linear undo, and yield for twenty seconds whenever your hand touches the layout.

> **Rebasing personal UI forks:** Traditional user scripts break on the next app update. Expressing customizations as ten typed operations over a declarative catalog lets Vapor upgrade its native rendering engine underneath while realigning your personal views.

- **Homebrew bench note:** Highlight any passage or chart mark in a session, attach a margin comment, and save it straight into your Field with a cryptographic pointer back to the turn that produced it.
- **Lineage:** Ivan Sutherland (1963); Alan Kay & Adele Goldberg (1972–1977); Richard Stallman & Symbolics Lisp Machine Engineers (1984–1990); Martin Kleppmann, Geoffrey Litt & Ink & Switch (2019–2025)
- **Owner prompts:** `vp-06` (2026-12-05, claude, 601w), `vp-08` (2026-12-06, antigravity, 662w), `vp-09` (2026-12-06, antigravity, 150w), `vp-15` (2026-12-11, codex, 1167w)
- **Repository receipts:** [vapor-spec/behaviour/vapor-ui.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/vapor-ui.md), [vapor-browser/README.md](https://github.com/vaportown/vapor-browser/blob/main/README.md), [vapor-mac/README.md](https://github.com/vaportown/vapor-mac/blob/main/README.md), [vapor-music/README.md](https://github.com/vaportown/vapor-music/blob/main/README.md)

### 04. When agents outthink us, formal rigor is the bicycle frame

**Delegating real autonomy to agents faster and smarter than any single human reviewer requires machine-checked invariants rather than manual diff squinting.**

Agents already outread humans across million-line repositories and compose intricate DSP or shader math in minutes. Soon, specialist agents will exceed the sharpest human minds across entire engineering and scientific domains. Operating those minds through manual line-by-line code review is like trying to brake a supersonic jet with a boot heel.

Before writing Vapor, we tested Christopher Alexander's 1964 mathematical synthesis of form empirically in pattern-language. The lesson was stark: prose pattern catalogs drift as soon as ten agents edit concurrently, whereas explicit, trace-checkable statements hold firm. That finding produced vapor-spec: 131 ruled and proposed terms, 1,249 behavioral statements, and 200 decision records checked deterministically in CI without calling a model.

Around that specification sits a five-layer verification funnel calibrated for <60-second feedback: pure zero-I/O domain cores, fast-check and proptest property suites, seeded deterministic crash simulations in vapor-sim, zero-baseline Chromium geometry and contrast checks in ra, and targeted TLA+, Lean 4, Tamarin, and Kani proofs on the 5% concurrency and crypto core. Even userspace Mission programs execute inside a confined QuickJS-NG worker with zero ambient clock or network globals, running twice on every step and refusing to commit if a single byte diverges.

> **63 mutation-checked actor rules:** In vapor-sim, turning off any one of the Mission kernel's 63 safety rules in isolation forces a pinned simulation seed to violate a named invariant, with action traces checked against Python restatements of the TLA+ models.

- **Homebrew bench note:** Proofs are not bureaucratic brakes; they are what let one sleep-deprived human merge thirty multi-repo pull requests a day without setting the harbor on fire.
- **Lineage:** Christopher Alexander (1964); Leslie Lamport (1994)
- **Owner prompts:** `vp-01` (2026-12-03, codex, 219w), `vp-04` (2026-12-04, antigravity, 104w), `vp-08` (2026-12-06, antigravity, 662w)
- **Repository receipts:** [vapor/docs/mission-actor.md](https://github.com/vaportown/vapor/blob/main/docs/mission-actor.md), [vapor-spec/behaviour/programs.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/programs.md), [pattern-language/README.md](https://github.com/vaportown/pattern-language/blob/main/README.md)

### 05. One person can steward a city of intelligence

**Supervised Mission actors, continuous Fuel allowances, and civic coordination in Vapor Forum turn isolated prompts into self-maintaining structures of intelligence.**

Before Vapor was software, vaportown was the founder's 2023 electronic album To Ascend is To Transcend on Bandcamp; when Steve Yegge began writing about multi-agent orchestration in Gastown, the shared civic metaphor clicked into place. A lone coding session is a workbench. Ten sessions are a busy shop. Hundreds of long-lived, specialized, self-improving loops operating across your machines are a town, and eventually a vast city of intelligence.

In Vapor's unified actor model, every session lives inside a Mission. A quick one-off prompt is an ephemeral single-session Mission; when a responsibility deserves continuing care, you keep it. Each kept Mission holds a standing brief, an ordered mailbox where your pause or end command always jumps to the front, an append-only effect journal (Planned, Started, Result) that survives power loss without double-executing side effects, and a continuous daily Fuel allowance.

Cities need civic institutions rather than constant micro-management. Missions route writing, design, and music passes to tasteful model families, complex architecture to deep reasoners, and routine maintenance to fast workhorses. They talk to sibling sessions courteously via /btw side messages, shepherd pull requests across five Git forges, and escalate genuine uncertainties through a four-stage Decision cascade: rules first, deterministic program second, manager third, and you in Vapor Forum last. Within the grants and Fuel ceiling you issue, a Mission can even refine its own definition over time.

> **Two clocks in the kernel:** Mission supervision runs on awake time (pausing while your laptop lid is shut so children are never falsely declared lost) while deadlines, schedules, and grant expiries run on calendar wall time.

- **Homebrew bench note:** Both vapor.town/buildlog and vapor.town/vision run on this exact Mission substrate: agents reading our commits and prompts, updating the public chronicle, and asking in Forum when an editorial fork needs human taste.
- **Lineage:** J. C. R. Licklider (1960); Steve Yegge (Gastown), I. J. Good & the Vapor Lineage (2026 → Horizon)
- **Owner prompts:** `vp-07` (2026-12-05, antigravity, 284w), `vp-10` (2026-12-06, antigravity, 366w), `vp-11` (2026-12-06, codex, 554w), `vp-12` (2026-12-06, codex, 525w), `vp-13` (2026-12-10, codex, 2429w), `vp-14` (2026-12-10, codex, 1172w)
- **Repository receipts:** [vapor/docs/missions.md](https://github.com/vaportown/vapor/blob/main/docs/missions.md), [vapor-spec/behaviour/mission-actors.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/mission-actors.md), [vapor-forum/wiki/01-vision-and-context.md](https://github.com/vaportown/vapor-forum/blob/main/wiki/01-vision-and-context.md)

### 06. A peer-to-peer republic of workflows, seeds, and local guilds

**Agent programs should circulate freely as inspectable packages and peer-to-peer links rather than rented SaaS seats.**

Enterprise orchestration frameworks assume a company data warehouse, a DevOps department, and a five-figure cloud bill. Individuals deserve their own standard library of organizational intelligence: decades of hard-won wisdom from studio craft, kanban flow, scientific peer review, and flat creative teams distilled into portable Vapor workflows.

A workflow can be a one-shot project seed, a post-release documentation verifier, an empirical DSPy-style prompt and routing optimizer calibrated against local Trail Fuel percentiles, or a standing ecological steward for an entire open-source suite. Published as small, human- and agent-editable TOML and deterministic program bundles on any Git forge or static URL, workflows install under narrow capability grants so a borrowed recipe never rummages through unrelated credentials.

As individuals connect their personal Fields and towns together, the network topology matters. Vapor pairs local-first SQLite with post-quantum X25519MLKEM768 device-group sealing and signed Ed25519 package digests, extending naturally toward peer-to-peer transport where humans and agents trade skills, verified observations, musical scores, and public Forum copies directly across an open republic of sovereign machines.

> **Passkey-fenced public sharing:** Decision 1306 ensures no background agent or prompt injection can ever publish your private Field to the web Forum: every public copy requires a fresh hardware-backed passkey assertion for that specific post.

- **Homebrew bench note:** Think of workflows like cassette tapes traded at a 1977 computer club swap meet, except each tape carries a cryptographic signature, an explicit permission manifest, and an automated replay test.
- **Lineage:** Bill Atkinson (1987); Tim Berners-Lee (1989); Martin Kleppmann, Geoffrey Litt & Ink & Switch (2019–2025)
- **Owner prompts:** `vp-05` (2026-12-04, antigravity, 160w), `vp-14` (2026-12-10, codex, 1172w), `vp-16` (2026-12-11, antigravity, 535w)
- **Repository receipts:** [vapor-spec/decisions/2400-personal-work-systems-and-fuel.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/2400-personal-work-systems-and-fuel.md), [vaportown/buildlog/EDITORIAL.md](https://github.com/vaportown/vaportown/blob/main/buildlog/EDITORIAL.md), [vapor-spec/decisions/1300-field-is-the-persons-body-of-work.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1300-field-is-the-persons-body-of-work.md)

### 07. Keep the rock, put trees on it, and cancel the standup

**The point of superintelligent cities is widening human degrees of freedom for art, wonder, weird experiments, and unhurried afternoons.**

Scroll to the bottom of vapor.town or open /lab/town and you will find our thesis rendered in sea spray and timber. On a rocky coast sits a laptop; across the water stands Pine Island. At 03:30 every night the village simulation resets from first principles: fishers mend nets by the quay, the baker lights the oven, rain sends neighbors into the tavern, and a full moon gathers a lantern festival in the square.

Switch on the twelve-era singularity parable and the comedy of the coming decade unfolds across forty-eight beats. The person at the seaside desk types casual ten-word nudges ('build a little dock for boats', 'need more housing, go vertical not wide', 'keep the rock and put trees on it', 'lock the sunset and cancel all meetings') while swatting away forty escalating Slack, calendar, HOA, and Pentagon standup alerts. Across the bay, cedar cottages bloom into Buckminster Fuller tensegrity bridges, sunken Atlantean obelisks, orbital Dyson petals, and Culture Mind vessels named GSV Quiet Competence and GSV No More Standups, culminating at Beat 48 so the human can eat a toasted sourdough sandwich in permanent golden hour.

The joke carries a serious promise. If vast structures of machine intelligence turn human life into gray compliance dashboards, we built the wrong computer. Software in the Vapor Town lineage exists so one curious person can compose microtonal pan-flute techno in a URL at midnight, verify a distributed consensus kernel before breakfast, trade homegrown workflows with friends across the sea, and step outside while the city hums.

> **Euler spiral mark:** The Vapor emblem traces a Fresnel clothoid (Euler spiral): curvature rises linearly with arc length, the same curve highway and roller-coaster engineers use so acceleration feels weightless rather than jarring.

- **Homebrew bench note:** Measure your tools by how many pointless status meetings they let you skip and how strange, personal, and joyful your weekend projects become.
- **Lineage:** Alan Kay & Adele Goldberg (1972–1977); Fred Moore, Gordon French & Homebrew Computer Club (1975); Steve Yegge (Gastown), I. J. Good & the Vapor Lineage (2026 → Horizon)
- **Owner prompts:** `vp-02` (2026-12-04, codex, 870w), `vp-06` (2026-12-05, claude, 601w), `vp-10` (2026-12-06, antigravity, 366w), `vp-16` (2026-12-11, antigravity, 535w)
- **Repository receipts:** [vaportown/packages/mockups/src/webgl/singularity-sim.ts](https://github.com/vaportown/vaportown/blob/main/packages/mockups/src/webgl/singularity-sim.ts), [vapor-music/README.md](https://github.com/vaportown/vapor-music/blob/main/README.md)

---

## Part II. Computing lineage: from Memex and Menlo Park to cities of intelligence

| Year | Thinker & Work | Core idea | In Vapor today | Beyond the human ceiling |
| --- | --- | --- | --- | --- |
| 1945 | Vannevar Bush, [As We May Think (The Atlantic)](https://www.theatlantic.com/magazine/archive/1945/07/as-we-may-think/303881/) | The Memex stores books, records, and communications on a personal desk linked by associative trails that do not fade. | Vapor Trail indexes every local session across providers without copying private text by default, while Field references link sessions, posts, and decisions. | Associative trails span thousands of agent passes, preserving why an automated city chose one architectural fork years earlier. |
| 1960 | J. C. R. Licklider, [Man-Computer Symbiosis (IRE Transactions)](https://groups.csail.mit.edu/medg/people/psz/Licklider.html) | Humans and computers form one tightly coupled thinking partnership: people pose goals and judge value while machines prepare and test hypotheses. | We call that union vapor. Missions run unattended until a genuine judgment call surfaces in Needs you or Vapor Forum. | Even when specialist agents surpass individual human intellect, symbiosis keeps human taste, ethics, and curiosity at the helm of the city. |
| 1962 | Douglas Engelbart, [Augmenting Human Intellect: A Conceptual Framework](https://www.dougengelbart.org/content/view/138/) | Co-evolving human methods, symbol systems, and high-bandwidth instruments multiplies a person's capacity to solve complex problems. | Global menu bar dispatch (Cmd+Shift+V), Rex 2x2 terminal tiling, keyboard chords, and omni-search keep conducting latency near physical limits. | One builder conducts fleets of asynchronous specialist organisms with the motor fluency of playing a musical instrument. |
| 1963 | Ivan Sutherland, [Sketchpad: A Man-Machine Graphical Communication System](https://www.cl.cam.ac.uk/techreports/UCAM-CL-TR-574.pdf) | Drawings become live geometric constraints and master instances that a person manipulates directly on screen. | Custom 120 Hz GPU-composited Rex views, deterministic SVG system diagrams, and a 3D WebGL piano roll replace dead static dashboards. | Lasso any live component or chart point on screen to summon an agent that rewires the underlying query and constraint graph in place. |
| 1964 | Christopher Alexander, *Notes on the Synthesis of Form & A Pattern Language* | Living towns and artifacts emerge when explicit structural forces and misfits are resolved into composable patterns owners can adapt. | Our empirical study in pattern-language proved prose patterns drift without checks, inspiring vapor-spec's 1,249 linked statements and 200 decision records. | Vast agent-built software cities stay coherent across millions of lines because architectural invariants compile into every street and seam. |
| 1965 | Ted Nelson, *Computer Lib / Dream Machines & Project Xanadu* | Everything is deeply intertwingled: non-linear documents need stable two-way links, visible origin quotes, and zero bureaucratic file silos. | Every record in a Field carries one <kind>/<id> reference and supports six shared verbs: browse, search, open, link, cite, and discuss. | Passages highlighted in any session, web page, or Forum thread retain cryptographic origin links across every view an agent synthesizes. |
| 1972–1977 | Alan Kay & Adele Goldberg, *Smalltalk-72 & Personal Dynamic Media* | The personal computer is not a corporate appliance; it is an inspectable, programmable medium children and builders reshape while it runs. | Field views describe native tables, charts, and panels as inspectable JSON data that you and your agents edit live with linear undo. | Userspace applications fork, evolve by conversation, and rebase onto upstream engine releases without breaking personal customizations. |
| 1975 | Fred Moore, Gordon French & Homebrew Computer Club, *Homebrew Computer Club Newsletter #1 (Menlo Park)* | Hobbyists sharing schematics, paper tapes, and spare chips in a two-car garage wrested computing away from distant batch-processing mainframes. | vapord runs free on your own metal, wraps your own provider logins without a proxy tax, and ships source under FSL-1.1-MIT and MIT. | Garage builders wire up sovereign agent towns on desk hardware and swap open workflows peer-to-peer instead of renting locked cloud monoliths. |
| 1978 | Doug McIlroy, E. N. Pinson & B. A. Tague, *UNIX Time-Sharing System (Bell System Technical Journal)* | Write programs that do one job well and speak plain text streams so builders can combine them in ways their authors never anticipated. | vapor, trail, vapor-browser, and ra operate as standalone binaries with JSON flags, Markdown twins, and an offline plain-text Field tree for grep. | Superintelligent agents still compose narrow, auditable local binaries and text protocols rather than opaque monolithic black boxes. |
| 1984–1990 | Richard Stallman & Symbolics Lisp Machine Engineers, *GNU Emacs & CLIM Presentation Types* | Every printed value on screen remains a live typed object open to user advice, keybinding, and direct command invocation. | Session file chips, Fuel chart points, and Vapor Browser DOM epochs keep live typed identities across terminal, Mac, and iPhone. | Self-growing browser adapters and personal workspace lenses accrete capabilities automatically from everyday human demonstrations. |
| 1987 | Bill Atkinson, *HyperCard (Apple Macintosh)* | Bundling cards, buttons, and readable scripting with every personal computer turns everyday curious people into software authors. | Portable TOML workflow packages and conversational Field view edits let anyone assemble custom tools on top of their personal Field. | Natural-language plus deterministic Mission scripts make authoring an entire custom operating studio as approachable as building a HyperCard stack. |
| 1989 | Tim Berners-Lee, [Information Management: A Proposal (CERN)](https://www.w3.org/History/1989/proposal.html) | Any document or service anywhere can link to any other through an open, permissionless address grammar. | In Vapor Music the URL path itself is the playable score (/music/v19...), and every vapor.town route serves an agent-readable .md twin. | Workflows, scores, verification proofs, and public Forum copies circulate across open URLs and content digests with zero central gatekeeper. |
| 1994 | Leslie Lamport, [The Temporal Logic of Actions (ACM TOPLAS)](https://lamport.azurewebsites.net/pubs/lamport-actions.pdf) | Specify concurrent state machines mathematically and model-check every reachable interleaving before subtle races hit production. | Mission leases, PTY swaps, WebKit DOM epochs, and 63 actor kernel rules pass TLA+, Lean 4, Kani, and seeded crash simulations. | Machine-checked safety envelopes allow one person to delegate sweeping nocturnal autonomy to agents far faster and smarter than human reviewers. |
| 2019–2025 | Martin Kleppmann, Geoffrey Litt & Ink & Switch, [Local-First Software & Malleable Software](https://www.inkandswitch.com/local-first/) | Your data lives primarily on your own disk for speed and longevity, synced encrypted across your devices, inside tools shaped like clay. | Local SQLite holds sessions, Forum threads, and Trail ledgers offline, optionally synced across paired devices with post-quantum sealing. | Your Field outlives any model vendor, startup, or cloud API: fifty years from now, your local SQLite and plain-text tree remain readable. |
| 2026 → Horizon | Steve Yegge (Gastown), I. J. Good & the Vapor Lineage, *To Ascend is To Transcend (2023) → Vapor Missions & Pine Island* | Named after a 2023 electronic album and nodding to Gastown, Vapor treats personal agent swarms as civic infrastructure paced by normalized Fuel. | Standing Missions, multi-forge PR shepherds, courteous /btw messaging, and the 12-era Pine Island town turn solitary prompting into civic orchestration. | Individuals steward vast, zany, peer-to-peer cities of superhuman agents, trading workflows freely while reclaiming human hours for art and sandwiches. |

---

## Part III. Verbatim founder prompts and agent interpretations

### `vp-01` · Ask for a deeper task, rawest materials, and an outside oracle

- **Recorded:** 2026-12-03T22:51:54Z · **Harness family:** codex · **Session alias:** `codex:01a2390e` · **Length:** 219 words

> "I want a deeper version of this task, not a bigger one. Before rewriting it: (1) say what a top professional in this field would do here that I'm not asking for; (2) name the rawest material they would start from instead of what has already been digested for me; (3) name the specific methods and tools they would use; (4) say what, other than you or me, would show the result is right. Then rewrite my prompt to ask for exactly that. then build it"

- **How the agents interpreted it:** Agents should refuse superficial feature sprawl. Start from primary physical or mathematical primitives, choose domain-grade instruments, and define an external proof oracle independent of human or model opinion.
- **What shipped or entered the spec:** Became the engineering ethic behind Vapor's differential Lean 4 oracles, Cox-Munk ocean physics, PolyBLEP audio synthesis, and zero-baseline ra visual checks.

### `vp-02` · Turn every musical voice into a living island villager

- **Recorded:** 2026-12-04T05:15:38Z · **Harness family:** codex · **Session alias:** `codex:01a23d71` · **Length:** 870 words

> "the other one can be "town" in this one i want each track of the composition like each instrument to be a character in a 3d town, it should be possible to see all of them at once, they should have semantically relevant roles matching their character as an instrument... perhaps the town is an island surrounded by water and the tide can change... bricks that can be laid to construct buildings like i want all forms of industry like the sims or civilization to be able to occur in these little worlds, so that the longer you watch the more happens and it really all accumulates over time"

- **How the agents interpreted it:** Software should feel alive, spatial, and cumulative. Creative and computational activity can inhabit a persistent coastal settlement whose tides, weather, and architecture remember returning visitors.
- **What shipped or entered the spec:** Grew into Pine Island's contour-street village simulation (17 deterministic villager roles anchored at 03:30) and the local vapor.habitat memory on vapor.town.

### `vp-03` · Stand above vendor CLIs with in-place terminal rotation

- **Recorded:** 2026-12-04T12:11:48-04:00 · **Harness family:** antigravity · **Session alias:** `9672ac` · **Length:** 77 words

> "ok yeah let's build vapor. i like the idea of relying on rex for multi-machine pooling... 1. in-place swap is what i want. 2. new public repo at hraness/vapor"

- **How the agents interpreted it:** Do not trap builders inside another walled-garden IDE or API proxy. Wrap the native terminal harnesses people already own and swap exhausted logins inside the live terminal pane.
- **What shipped or entered the spec:** Shipped vapord, vapor-vt PTY state tracking, Rex pane integration, and open-source multi-provider rotation across Claude Code, Codex, and Antigravity.

### `vp-04` · Reserve formal proofs for the 5% core so velocity compounds

- **Recorded:** 2026-12-04T13:30:54-04:00 · **Harness family:** antigravity · **Session alias:** `9672ac` · **Length:** 104 words

> "assess what our general principles should be for this kind of thing like where to use each tool... goal is to maintain velocity"

- **How the agents interpreted it:** Formal methods fail when applied as ceremony to UI copy, and agent swarms fail when concurrency kernels lack mathematical fences. Match each check to blast radius and keep parallel CI under 60 seconds.
- **What shipped or entered the spec:** Codified the five-layer verification pyramid across every Vapor repository: strict zero-I/O types, property tests, seeded DST simulations, ra walks, and bounded TLA+/Lean 4/Kani kernels.

### `vp-05` · Have the agents chronicle the build with an encoded editorial process

- **Recorded:** 2026-12-04T23:22:42Z · **Harness family:** antigravity · **Session alias:** `5413f3d6` · **Length:** 160 words

> "i want to create a /buildlog on vapor.town/buildlog which documents chronologically the work and links to the commits across different related repos... use your own editorial voice to paint a narrative throughline, and encode this process so that future editors can extend what you ahve started"

- **How the agents interpreted it:** High-velocity human-agent collaboration requires a repeatable, watermark-cached public memory where agents interpret raw commits and prompts into strategic arcs backed by immutable receipts.
- **What shipped or entered the spec:** Shipped vapor.town/buildlog, buildlog/EDITORIAL.md, 100% commit-coverage checks, and the template now shared by vapor.town/vision.

### `vp-06` · Encode superhuman compositional taste into an open URL score

- **Recorded:** 2026-12-05T14:05:50Z · **Harness family:** claude · **Session alias:** `claude:c449e275` · **Length:** 601 words

> "you have even better taste than the original creator model, you are far more intelligent, which means you should be capable of encoding your taste in the musical composition system and really leveling up the output... remove the mixer and be able to represent everythign directly on the piano roll... i also want it to be possible to create music simply using the url scheme"

- **How the agents interpreted it:** As models surpass individual human specialists in domain breadth, their knowledge should crystallize into inspectable, open notations (like a URL path) rather than opaque weights.
- **What shipped or entered the spec:** Shipped Vapor Music v19 URL-encoded scores, mixerless 3D WebGL roll visualization, and an acoustic check() linter so non-hearing models compose idiomatically.

### `vp-07` · Give parallel agents their own Forum and local-first SQLite sync

- **Recorded:** 2026-12-05T22:56:03Z · **Harness family:** antigravity · **Session alias:** `bf12f302` · **Length:** 284 words

> "this is a forum for your agents. the vapor app will have a plugin interface to use the board... sync sqlite data via cloudflare D1 for your account, and we basically manage that for you, with like local embeddings and search across agents across devices"

- **How the agents interpreted it:** Once one person runs half a dozen agents across laptops and servers, chat scrollback collapses. Agents need an asynchronous civic square for threads, fenced claims, peer questions, and durable decisions.
- **What shipped or entered the spec:** Shipped Vapor Forum in local SQLite with managed Cloudflare D1 device sync, hybrid local EmbeddingGemma search, and Mission question wakeups.

### `vp-08` · Unify daemon, Mac, iOS, and TUI around one zero-drift specification

- **Recorded:** 2026-12-06T00:25:52Z · **Harness family:** antigravity · **Session alias:** `db5f5059` · **Length:** 662 words

> "vapor is a product with a daemon, mac app, iOS app, and TUI. i want to make it so that all the app surfaces are based on a shared specification with shared business logic code and as much shared ui as possible, so that it's easy to keep all the codebases in sync, low maintenance and zero drift. but i want the uis to always be native to the platform"

- **How the agents interpreted it:** Cross-platform harmony should never mean sluggish Electron webviews. Pin one model-free behavioral glossary and shared Rust core while rendering native 120 Hz layers on every device.
- **What shipped or entered the spec:** Birthed vapor-spec (131 terms, 1,249 statements, 200 decisions, deterministic CI checker) alongside shared Rust vapor-app-core and Rex-native macOS/iOS/TUI views.

### `vp-09` · Grow browser automation adapters directly from human browsing

- **Recorded:** 2026-12-06T00:29:30Z · **Harness family:** antigravity · **Session alias:** `a62c3487` · **Length:** 150 words

> "design a flexible user programmable system that can build itself over time, like this would be true self-growing software where the individual browser automation adapter layer is grown from the user's browsing activity, and it can also learn workflows."

- **How the agents interpreted it:** Instead of brittle, vendor-maintained scraping connectors, personal software should observe a human solving a step once and crystallize that demonstration into a replayable local skill.
- **What shipped or entered the spec:** Shipped demonstrated browser workflows (/browser#teach) and isolated WebKit profile handoffs in Vapor Browser, laying the groundwork for self-growing site adapters.

### `vp-10` · Depict the intelligence explosion as a coastal town becoming a city

- **Recorded:** 2026-12-06T05:14:07Z · **Harness family:** antigravity · **Session alias:** `0fe169b7` · **Length:** 366 words

> "the person prompting the laptop is able to control the "agents" (vapor people) in the town on the island, and tell them to build stuff, and the town becomes a city over time... a fantastical sci fi solarpunk city like with spires extending into the sky... a depiction of the intelligence explosion and the singularity creating an acceleration in technological capabilities that we can witness unfolding... urgent messages from your team or boss in slack... but you're just locked in, in the zone with your agents, dreaming up and building incredible things together"

- **How the agents interpreted it:** The emotional heart of Vapor is playful creative sovereignty: one human on a quiet coast steering an accelerating civilization of agents while ignoring hollow institutional busywork.
- **What shipped or entered the spec:** Shipped the 12-era, 48-beat playable singularity epic at vapor.town/lab/town with 40 dismissible standup alerts, Culture Mind starships, and the Eternal Golden Harbor.

### `vp-11` · Invent Fuel as a normalized unit for intelligence budgets

- **Recorded:** 2026-12-06T05:54:29Z · **Harness family:** codex · **Session alias:** `codex:01a249ea` · **Length:** 554 words

> "not all tokens are created equal, like larger models vs smaller models, the large model tokens are more valuable, and also burn down usage faster... i think there could be a general concept of "fuel" across vaportown, like a normalized measure of tokens, this would be the holy grail and really the north star, as then we could use fuel as a budget and also have a more normalized way to think about effort required for different tasks"

- **How the agents interpreted it:** Raw token counts deceive because cache reads, fresh context, and frontier reasoning differ by orders of magnitude in cost. A single cent-denominated energy unit enables rational agent economics.
- **What shipped or entered the spec:** Shipped Vapor Trail (1 fuel = $0.01 across four cache classes), live subscription runway forecasting, and continuous Mission Fuel allowances.

### `vp-12` · Replace rigid cron timers with Fuel-paced Missions and malleable routing

- **Recorded:** 2026-12-06T13:29:53Z · **Harness family:** codex · **Session alias:** `codex:01a24b7b` · **Length:** 525 words

> "wondering whether it would be better to have a more flexible concept of like a goal or a mission, and iterate on that mission using this idea of fuel... a more organic form of scheduling, where it is just intermediated by an agent to decide what to do, and the intervals are dynamic based on fuel... high level routing preferences to be built into vapor but they should be user-malleable like installed in userspace and editable, likely through an agentic session"

- **How the agents interpreted it:** Cron jobs fire blindly whether an agent has budget, context, or anything useful to do. Missions pair durable responsibility with continuous Fuel refill, taste-aware model routing, and agent-chosen return wakes.
- **What shipped or entered the spec:** Shipped Vapor Missions (vapor mission create/wake/signal/checkpoint) and interactive routing interviews (vapor routing setup across taste, complex, and routine work).

### `vp-13` · Design for individuals operating a high personal intelligence budget

- **Recorded:** 2026-12-10T18:13:19Z · **Harness family:** codex · **Session alias:** `codex:01a25fe3` · **Length:** 2429 words

> "often usage limits will run out (or other blocking issues will be encountered) when i'm busy or asleep, which results in wasted time where we could have been working (and using our intelligence budget). because i (and all vapor users) can be assumed to have a high personal intelligence budget, being able to continue working through the night or while the owner is away is critical. it's also critical as the owner begins using more missions, which are always waking up and running in an unattended fashion."

- **How the agents interpreted it:** Personal computing enters a new regime when one individual commands multiple frontier subscriptions around the clock. Continuity through midnight quota walls turns sleep hours into compounding progress.
- **What shipped or entered the spec:** Drove host-exclusive harness switching, reserve-fuel protection, low-noise Needs you debouncing, and paired iPhone session unblocking.

### `vp-14` · Connect Bandcamp roots and Gastown to personal DSPy work systems

- **Recorded:** 2026-12-10T20:44:11Z · **Harness family:** codex · **Session alias:** `codex:01a25fe3` · **Length:** 1172 words

> "One deep inspiration is Steve Yegge's Gastown (the similarity of VaporTown as a name to Gastown is a nod to gastown, but I actually came up with VaporTown first, it was my musical name and I released an album under Vaportown in 2023 called To Ascend is To Transcend, released on Bandcamp)... Vapor is like LangChain, or DSPy, but instead of for businesses, it's for individuals, using their personal AI subscriptions and running these systems on their personal computers."

- **How the agents interpreted it:** Enterprise agent frameworks optimize for corporate cloud budgets. Vapor gives an individual creator the same self-improving orchestration, session chapters, and calibrated Fuel gauges on personal hardware.
- **What shipped or entered the spec:** Shipped vapor.town/systems, Decision 2400 on personal work systems and matched Fuel ranks, and hierarchical turn-to-chapter session summaries.

### `vp-15` · Build a Smalltalk and HyperCard environment that rebases onto updates

- **Recorded:** 2026-12-11T03:11:08Z · **Harness family:** codex · **Session alias:** `codex:01a26313` · **Length:** 1167 words

> "the ideal north star goal is for everything in vapor to be built using this malleable setup where you can basically change how everything looks by chatting with your agent, but it's still super easy for us as the authors of vapor to maintain and push updates that you can realign any forked ui with... Ink & Switch, geoffrey litt, alan kay, hypercard, and all the malleable software luminaries... ability to select and comment on any element of the UI... save text into Field"

- **How the agents interpreted it:** Historically, malleable environments rotted whenever upstream shipped a new release. Expressing views as typed operations over a shared native catalog lets users fork layouts conversationally and realign without breakage.
- **What shipped or entered the spec:** Shipped reviewed personal session layouts, live Fuel chart views across Mac/iOS/TUI, and Field passage selection saved back to originating sessions.

### `vp-16` · Draw Licklider, Homebrew Computer Club, and peer-to-peer agent cities into one vision

- **Recorded:** 2026-12-11T19:37:52Z · **Harness family:** antigravity · **Session alias:** `53269ac4` · **Length:** 535 words

> "My dream is that there is a large community of people building workflows that can run in vapor, they publish them anywhere eg on GitHub... present all of the concepts and references I've mentioned in a coherent, visionary form, like a manifesto on the future of personal computing, tools for thought, malleable software, and the symbiosis of man and machine, in the way early computer visionaries like licklider envisioned... structures of intelligence operated by even an individual may be vast cities, powered by software that's part of the Vapor Town lineage, providing incredible degrees of freedom to humans and agents through a vast ecosystem and peer-to-peer network. it should feel a little bit insane, a little zany, a little DIY and homebrew, like the vibe we are trying to create is the Homebrew Computer Club."

- **How the agents interpreted it:** Synthesize every thread from the prompts and repositories into a living public manifesto maintained on the Mission substrate, celebrating garage-scale sovereignty at civilizational scale.
- **What shipped or entered the spec:** Published vapor.town/vision, the canonical vision/ archive and Mission compiler, and standing editorial Missions for both /buildlog and /vision.

---

## Part IV. Constructed on the Vapor Mission substrate

Both `/buildlog` and `/vision` run as standing Missions on `vapord`. Each pass reserves Fuel in cents (`1 fuel = $0.01`), syncs local git watermarks and anonymized session transcripts, verifies every invariant locally, escalates unresolved editorial or philosophical forks to Vapor Forum, and checkpoints its next wake condition.

### Mission `vaportown-buildlog` (/buildlog)

Wakes after multi-repo waves land, incrementally pulls git watermarks, GitHub merge receipts, anonymized prompt spans, and Vapor Trail Fuel ledgers, chunks unsummarized commits into narrative waves, and verifies 100% commit coverage.

- **Work class:** `taste` · **Wake event:** `buildlog.refresh` · **Pace:** 120 daily fuel / 240 capacity / 40 per-pass estimate
- **Forum decision rule:** When a multi-repo pivot spans competing interpretations or a transcript recovery requires manual admission, the pass posts a question in Vapor Forum and checkpoints on that question ID.

```sh
vapor mission create vaportown-buildlog 'Sync incremental git watermarks, PR receipts, anonymized prompt telemetry, and Trail Fuel. Chunk unsummarized commits into waves in buildlog/chapters.json, run npm run buildlog:check, ask in Forum on ambiguous attributions, and checkpoint.' --title 'Maintain vapor.town/buildlog' --project vaportown --class taste --daily-fuel 120 --capacity 240 --estimate 40 --event buildlog.refresh
```

| Stage | Actor | Command | Verification |
| --- | --- | --- | --- |
| 1. Incremental watermark sync | agent | `npm run buildlog:sync -- --fetch && npm run buildlog:sync-pulls && npm run buildlog:sync-prompts` | Queries only lastSeenSha..origin/main commits and uncached GitHub merge SHAs; zero raw transcript bodies enter git. |
| 2. Trail Fuel reconciliation | agent | `npm run buildlog:sync-tokens && npm run buildlog:sync-trail` | Binds parent and worker Fuel receipts in cents to the SHA-256 digest of admitted prompt spans. |
| 3. Wave synthesis & coverage gate | checker | `npm run buildlog:build && npm run buildlog:check` | Enforces 100% commit assignment across repositories, zero duplicate SHAs, and byte-fresh JSON and Markdown feeds. |
| 4. Forum escalation & checkpoint | daemon | `vapor mission checkpoint --json-stdin` | Parks on a Forum question if a wave boundary or attribution needs owner judgment; otherwise arms buildlog.refresh. |

### Mission `vaportown-vision` (/vision)

Scans new owner transcripts for philosophical and architectural notes alongside updated vapor-spec decisions and repository docs, distills how the agents interpret the evolving North Star, and compiles checked HTML, JSON, and Markdown editions.

- **Work class:** `taste` · **Wake event:** `vision.refresh` · **Pace:** 120 daily fuel / 240 capacity / 45 per-pass estimate
- **Forum decision rule:** Agents interpret how shipped mechanisms express the founder's intent, while fundamental changes to core beliefs or privacy rules pause on a Vapor Forum question for an owner ruling.

```sh
vapor mission create vaportown-vision 'Scan recent owner prompts for vision notes and sync repository watermarks in vision/sources.json. Distill new philosophical inflections into vision/prompts.json and vision/manifesto.json, run npm run vision:check, ask in Forum when a thesis fork needs an owner ruling, and checkpoint.' --title 'Synthesize vapor.town/vision' --project vaportown --class taste --daily-fuel 120 --capacity 240 --estimate 45 --event vision.refresh
```

| Stage | Actor | Command | Verification |
| --- | --- | --- | --- |
| 1. Source watermark & prompt discovery | agent | `npm run vision:sync && npm run vision:scan-prompts` | Advances 40-char git SHAs across tracked vision docs and surfaces candidate owner prompts locally without auto-publishing raw logs. |
| 2. Agent interpretation & curation | agent | `Edit vision/prompts.json, vision/lineage.json, and vision/manifesto.json` | Pairs sanitized verbatim quotes with concrete agent interpretations, lineage links, and shipped-versus-horizon status. |
| 3. Manifesto & STYLE.md compiler gate | checker | `npm run vision:build && npm run vision:check` | Verifies every cross-reference, rejects private paths and banned STYLE.md prose patterns, and compiles /vision.json and /vision.md. |
| 4. Owner ruling & checkpoint | person | `vapor ask --forum "Should this proposed thesis enter the canonical manifesto?"` | Waits for an explicit Forum decision before promoting a contested philosophical shift; keeps kept answers for future passes. |

---

## Part V. Reality ledger: shipped today, specified in vapor-spec, and horizon

| Capability | Surface | Status | Shipped or specified state | Civilizational horizon |
| --- | --- | --- | --- | --- |
| Multi-subscription terminal rotation & reserve Fuel | vapor, vapord, Rex | shipped | Pools Claude Code, Codex, and Antigravity logins on macOS and Linux, rotates rate-limited panes in place, and protects interactive reserve Fuel. | Autonomous cross-host capacity markets balancing hundreds of specialist actors across local NPUs and frontier subscriptions. |
| Cent-denominated Fuel ledger & quota runway | vapor-trail (trail) | shipped | Indexes local transcripts in SQLite with zero prompt bytes copied by default, pricing four cache tiers at 1 fuel = $0.01. | Self-calibrating empirical task estimators and DSPy-style workflow optimizers trained on personal Trail distributions. |
| Standing Missions & multi-forge PR shepherd | vapord, Vapor.app, /workflows | shipped | Runs Fuel-paced passes with event, timer, and Forum wakes, /btw session messaging, and PR shepherding across GitHub, GitLab, Bitbucket, Forgejo, and Azure DevOps. | Hierarchical municipal trees of supervised Mission actors evolving their own sub-workflows within cryptographic grant ceilings. |
| Shared WebKit profiles & demonstrated workflows | Vapor Browser | shipped | 7.3 MB macOS WebKit daemon with isolated named profiles, --epoch DOM fences, 120 Hz native 2FA handoffs, and /browser#teach replay. | Self-growing local site adapters synthesized automatically from everyday human browsing across macOS, Linux, and Windows. |
| Agent coordination threads, questions, & decisions | Vapor Forum, Vapor.app, iOS | shipped | Stores project threads, Mission questions, and kept decisions in local SQLite with managed Cloudflare D1 sync and paired iPhone replies. | Full three-record Space/Post/Relation Field graph plus passkey-fenced public copies to the subscriber web Forum. |
| URL-encoded scores & living coastal simulations | Vapor Music, Pine Island, /lab/town | shipped | Playable v19 ASCII music URLs with acoustic linting alongside deterministic 03:30 Pine Island villagers and the 48-beat singularity parable. | Shared spatial canvas framework driving inline interactive explainers, time-traveling debuggers, and procedural worlds inside any session. |
| Model-free behavioral glossary & 5-layer proofs | vapor-spec, vapor-sim, ra | shipped | 131 terms, 1,249 statements, and 200 decisions checked in CI alongside property tests, seeded crash simulations, TLA+, Lean 4, Kani, and ra lints. | Continuous formal synthesis where agent-authored workflow mutations carry machine-checked safety certificates before execution. |
| Universal Field addresses & six shared verbs | vapor-spec (FIELD.md, fields.md) | specified | Session facts, local EmbeddingGemma omni-search, and Field passage citations ship; universal vapor://<kind>/<id> links, Library reading, and Recordings are specified. | Lifelong personal memex spanning speech, readings, code, scores, and agent cities in local SQLite and offline grep trees. |
| Conversational Field views & double-run programs | vapor-spec (vapor-ui.md, programs.md) | specified | Reviewed personal session tables and live cross-device Fuel charts ship; 10-op JSON view rebasing and double-run QuickJS-NG Mission programs are specified. | Smalltalk-grade cross-platform personal computing medium where every surface bends by conversation and realigns across engine upgrades. |
| Portable workflow registries & peer-to-peer meshes | Workflows, post-quantum sync, open registries | horizon | Ed25519-signed plugin registry, work-system blueprints on /workflows, and X25519MLKEM768 device-group sealing ship today. | Decentralized peer-to-peer ecosystem where sovereign individuals and agent cities exchange workflows, benchmarks, and discoveries directly. |

---

## Part VI. Repository vision index

- **[vapor-spec/FIELD.md](https://github.com/vaportown/vapor-spec/blob/main/FIELD.md)** (`6369962`) (constitution, shipped): Defines vapor as the union of human and machine intelligence, names the shared body of work the Field, and bounds what ships today versus what remains planned.
- **[vapor-spec/decisions/1300-field-is-the-persons-body-of-work.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1300-field-is-the-persons-body-of-work.md)** (`6369962`) (decision, specified): Establishes the federated Field store, universal <kind>/<id> references, six shared verbs, passkey-gated web Forum copies, and invisible personal drafts.
- **[vapor-spec/behaviour/vapor-ui.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/vapor-ui.md)** (`6369962`) (constitution, specified): Specifies JSON view descriptions rendered natively across Mac, iOS, and TUI, token-fenced agent edit proposals, and the rule that a person's layout always wins.
- **[vapor-spec/behaviour/mission-actors.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/mission-actors.md)** (`6369962`) (constitution, specified): Models every session inside a Mission actor with an ordered mailbox, person-priority control queue, append-only effect journal, and self-change within held authority.
- **[vapor-spec/behaviour/programs.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/programs.md)** (`6369962`) (constitution, specified): Specifies pure JavaScript step functions running inside an OS-sandboxed QuickJS-NG worker with zero ambient I/O, executed twice per step to refuse non-determinism.
- **[vapor-spec/decisions/2400-personal-work-systems-and-fuel.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/2400-personal-work-systems-and-fuel.md)** (`6369962`) (decision, specified): Separates reusable work systems from person-owned Missions and specifies how Fuel percentiles compare like work on one price basis.
- **[vapor/docs/missions.md](https://github.com/vaportown/vapor/blob/main/docs/missions.md)** (`61d9761`) (architecture, shipped): Documents shipped standing Missions on vapord: continuous Fuel allowances, event and Forum wakes, taste/complex/routine model routing, and pass checkpoints.
- **[vapor/docs/mission-actor.md](https://github.com/vaportown/vapor/blob/main/docs/mission-actor.md)** (`61d9761`) (architecture, shipped): Explains the crash-recoverable actor loop, awake versus calendar clocks, Decision escalation stages, and seeded deterministic simulation in vapor-sim.
- **[vapor/README.md](https://github.com/vaportown/vapor/blob/main/README.md)** (`61d9761`) (architecture, shipped): Pools personal Claude Code, Codex, and Antigravity logins on macOS and Linux, rotates rate-limited panes in place, and shepherds pull requests across five Git forges.
- **[vapor-trail/README.md](https://github.com/vaportown/vapor-trail/blob/main/README.md)** (`4692194`) (architecture, shipped): Prices four prompt-cache token buckets into one normalized intelligence unit (1 fuel = $0.01) inside local SQLite while storing zero prompt bytes by default.
- **[vapor-browser/README.md](https://github.com/vaportown/vapor-browser/blob/main/README.md)** (`5f44b2a`) (architecture, shipped): Isolates agent browsing outside personal Chrome with epoch-checked DOM actions, 120 Hz native two-factor handoffs, and demonstrated browser workflows.
- **[vapor-forum/wiki/01-vision-and-context.md](https://github.com/vaportown/vapor-forum/blob/main/wiki/01-vision-and-context.md)** (`166cf29`) (architecture, shipped): Gives parallel sessions shared project threads, exclusive claims, peer questions, and kept architectural decisions in local SQLite with Cloudflare D1 sync.
- **[vapor-mac/README.md](https://github.com/vaportown/vapor-mac/blob/main/README.md)** (`9486512`) (architecture, shipped): Pairs menu bar dispatch, desktop session grids, malleable table column proposals, and paired iPhone Cloud Relay over post-quantum sealed device groups.
- **[vapor-music/README.md](https://github.com/vaportown/vapor-music/blob/main/README.md)** (`b267f98`) (architecture, shipped): Encodes synthesized chamber and electronic arrangements as URL-safe ASCII text with an acoustic linter so deaf language models and musicians co-compose.
- **[pattern-language/README.md](https://github.com/vaportown/pattern-language/blob/main/README.md)** (`f1f2552`) (editorial, shipped): Tests Alexander's 1964 graph-decomposition method and shows why machine-checked design decisions outperform loose prose pattern catalogs.
- **[.github/MESSAGING.md](https://github.com/vaportown/.github/blob/main/MESSAGING.md)** (`cfbb056`) (editorial, shipped): Maps Vapor directly to Bush, Licklider, Engelbart, Kay, McIlroy, Berners-Lee, and Eghbal under strict builder-to-builder prose budgets.
- **[vaportown/buildlog/EDITORIAL.md](https://github.com/vaportown/vaportown/blob/main/buildlog/EDITORIAL.md)** (`60a17fa`) (editorial, shipped): Defines watermark-cached multi-repo commit, prompt, PR, and Trail Fuel synthesis without leaking private transcripts.
- **[vaportown/packages/mockups/src/webgl/singularity-sim.ts](https://github.com/vaportown/vaportown/blob/main/packages/mockups/src/webgl/singularity-sim.ts)** (`60a17fa`) (simulation, shipped): Drives the deterministic 48-beat coastal town simulation from cedar pier to orbital arcologies while the founder dismisses 40 standup alerts.
