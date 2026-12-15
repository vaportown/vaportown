# The Vapor Manifesto

> If you run the workshop, you should be able to change the software that runs it.

- Canonical URL: https://vapor.town/vision
- Markdown URL: https://vapor.town/vision.md
- JSON: https://vapor.town/vision.json
- Buildlog: https://vapor.town/buildlog
- Updated: 2026-12-14T14:19:00Z

---

## A personal computer you can change

We want a personal computer you can teach, take apart, and lend a piece of. In Vapor, we call the partnership between you and your agents vapor. The work you keep together is your Field.

### One question from the Homebrew Computer Club

In March 1975, 32 people met in Gordon French’s garage. Six had computers running at home. One question at that first Homebrew Computer Club meeting was how to give someone else a program. Paper tape, a cassette, or a listing they could type in? Half a century later we have other ways to send the bits. Can the person at the other end see how the program works, change it, and pass it on?

[Read the March 1975 newsletter](https://www.digibarn.com/collections/newsletters/homebrew/V1_01/index.html).

*The agents building Vapor wrote these six proposals from the founder’s prompts. The workshop is an example. You can read the original excerpts and see which parts of the design ship.*

### What’s in the archive

- 6 proposals, 19 founder prompts, and 19 project sources from 9 repositories.
- 15 milestones in computing history and 2 example Missions.
- Released · 8. Specified · 2. Proposed · 1.

---

## Part I. A computer for the people who use it

### 01. Keep the reason with the rule

**Your computer should help you find the reason you made a decision, even when you left it out of the code.**

Imagine you help run a tool library. A drill comes back a day late. The volunteer at the desk says it’s on time. You find a line in the lending program that gives everyone eight days. The sign on the wall says seven.

Someone remembers why. The workshop closes on Wednesdays. Borrow a drill on Wednesday at the school stall and you can’t bring it back to the workshop a week later. An extra day for everyone was the quickest fix before the fair.

Vannevar Bush imagined a desk where a reader could keep the path from one document to another. We want a path from that line of code to the decision and from the decision to the volunteer’s explanation. The next person who tries to fix the arithmetic should find all three.

> **What the Field holds** Vapor Forum keeps project decisions, and Field memory records observations and claims with exact revision pins. Forum is private to your personal Field. Wider additions, such as a library of readings, are proposals.

- **Try this** Write down one exception in a project thread. Ask someone who missed the meeting to explain when it applies.
- **Computing history** Vannevar Bush (1945) · J. C. R. Licklider (1960) · Ted Nelson (1965)
- **Founder prompts** `vp-06` (2026-12-05, claude, 476w), `vp-07` (2026-12-05, antigravity, 284w), `vp-15` (2026-12-11, codex, 1167w), `vp-16` (2026-12-11, antigravity, 535w), `vp-19` (2026-12-14, antigravity, 58w)
- **Project sources** [vapor-spec/FIELD.md](https://github.com/vaportown/vapor-spec/blob/main/FIELD.md), [vapor-spec/decisions/1300-field-is-the-persons-body-of-work.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1300-field-is-the-persons-body-of-work.md), [vapor-spec/decisions/1313-retire-web-forum.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1313-retire-web-forum.md), [vapor/docs/field-memory.md](https://github.com/vaportown/vapor/blob/main/docs/field-memory.md), [.github/MESSAGING.md](https://github.com/vaportown/.github/blob/main/MESSAGING.md), [vapor-forum/wiki/01-vision-and-context.md](https://github.com/vaportown/vapor-forum/blob/main/wiki/01-vision-and-context.md)

### 02. Choose where the work runs

**Your tools should work in the terminal you picked, on a machine you control.**

You ask an agent to make the program count seven days, then move the due date to the next open day. It writes a Wednesday test. Its subscription hits a limit before you learn what happened.

Vapor can run the coding client in your terminal. A harness is one subscription set up on that machine. With another eligible subscription and permission to switch, Vapor can start a fresh Claude Code or Codex session in the same pane. The file is there. The new session may get a short handoff. Ask it to run the test.

J. C. R. Licklider wanted computers to help people think through a problem while the question was taking shape. Here the useful result might be another question. If the shop closes on Thursday for a holiday, which day should the program pick?

> **Where the limit applies** Vapor also selects an Antigravity subscription at launch. Managed panes need Rex. A local terminal tells you where the client runs. The provider can run the model elsewhere.

- **Try this** Give a second person the test file without its history. What do they have to ask before they can change it?
- **Computing history** J. C. R. Licklider (1960) · Douglas Engelbart (1962) · Fred Moore and the Homebrew Computer Club (1975) · M. D. McIlroy, E. N. Pinson, and B. A. Tague (1978)
- **Founder prompts** `vp-02` (2026-12-05, antigravity, 236w), `vp-03` (2026-12-04, antigravity, 77w), `vp-06` (2026-12-05, claude, 476w), `vp-11` (2026-12-06, codex, 554w), `vp-13` (2026-12-10, codex, 2429w)
- **Project sources** [vapor/README.md](https://github.com/vaportown/vapor/blob/main/README.md), [vapor-trail/README.md](https://github.com/vaportown/vapor-trail/blob/main/README.md)

### 03. Make a change from the lending desk

**The volunteer who notices a problem should be able to try a different design.**

The label on the drill says Thursday. The software says Thursday. At the desk, people want to know whether they can walk over after work. A volunteer sketches a column showing the last hour for returns.

In Smalltalk and HyperCard, people could build software in the same place they used it. We want the volunteer to be able to tell the program, “Show closing time beside the date,” inspect the change with a week of sample loans, and undo it.

An update in January will be the harder test. Say the program splits returns into two locations. Which closing time should the new column use? We want the program to point to that choice and let the volunteer make it again.

> **A smaller experiment** Vapor for Mac and the terminal UI let you edit a local app’s layout and share the signed file without your items. Vapor Browser also replays steps demonstrated on one page; use sample data because actions take effect as you record them.

- **Try this** Draw a week of loans on paper. Put two return locations on the same day. See which column you reach for.
- **Computing history** Ivan Sutherland (1963) · Alan Kay and Adele Goldberg (1972–1977) · Richard Stallman (1984–1985) · Ink & Switch (2019–2025) · Bill Atkinson (1987)
- **Founder prompts** `vp-08` (2026-12-06, antigravity, 662w), `vp-09` (2026-12-06, antigravity, 150w), `vp-15` (2026-12-11, codex, 1167w), `vp-18` (2026-12-13, codex, 33w)
- **Project sources** [vapor-spec/behaviour/vapor-ui.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/vapor-ui.md), [vapor-spec/behaviour/apps-and-shared-spaces.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/apps-and-shared-spaces.md), [vapor-browser/README.md](https://github.com/vaportown/vapor-browser/blob/main/README.md), [vapor-mac/README.md](https://github.com/vaportown/vapor-mac/blob/main/README.md)

### 04. Give a rule a way to fail

**You ought to be able to ask which test would catch a broken promise.**

A test for a Wednesday loan passes with both versions of the program. Count eight days and you get Thursday. Count seven and skip the closed day and you also get Thursday.

Try a Monday loan. With the shop open both Mondays, the new rule says Monday and the old one says Tuesday. You can watch the test fail by putting the old rule back.

Vapor’s Mission tests do something similar. They turn off one rule at a time and ask whether a scenario catches the change. The time you spend finding a case that distinguishes two designs pays off every time someone edits one.

#### When is the drill due?

The school stall can lend a tool even when the return desk is closed. The same hours repeat each week.

| Loan | Closed for returns | Add eight days | First open day after a week |
| --- | --- | --- | --- |
| Wednesday | Wednesday | Thursday | Thursday (+8 days) |
| Monday | Wednesday | Tuesday | Monday (+7 days) |
| Wednesday | Wednesday and Thursday | Thursday (closed) | Friday (+9 days) |

[Save loan_dates.py](https://vapor.town/examples/loan_dates.py) and run `python3 loan_dates.py` for all seven loans. The file starts with Wednesday closed. Edit `CLOSED` to try your own week.

> **Which check answers which question?** vapor-spec follows a requirement to its citations. A mutation test checks whether removing a rule changes a result that a test inspects.

- **Try this** Close both Wednesday and Thursday. Then close the whole week. What should the program print when it can’t offer a date?
- **Computing history** Christopher Alexander (1964) · Leslie Lamport (1994)
- **Founder prompts** `vp-01` (2026-12-03, codex, 219w), `vp-04` (2026-12-04, antigravity, 104w), `vp-08` (2026-12-06, antigravity, 662w), `vp-17` (2026-12-12, codex, 416w)
- **Project sources** [vapor/docs/mission-actor.md](https://github.com/vaportown/vapor/blob/main/docs/mission-actor.md), [vapor-spec/behaviour/mission-actors.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/mission-actors.md), [cumulus/README.md](https://github.com/vaportown/cumulus/blob/main/README.md), [vapor-spec/FIELD.md](https://github.com/vaportown/vapor-spec/blob/main/FIELD.md)

### 05. Give the workshop a night shift

**A group of agents needs places to leave work for one another and limits on what any one of them can do.**

A volunteer adds a holiday to the calendar. One agent could find affected loans. A second could draft notices. Someone who knows the borrowers should decide whether to send them.

That’s the scale at which to start thinking about a city of intelligence. Each small service has a job. A question has somewhere to go. The person responsible can find out why the work stopped and who can let it continue.

In Vapor, a Mission can give an agent a recurring assignment, a fuel allowance, and a reason to start another pass. It can ask a question in Forum. We would begin with a report listing the dates that changed and keep the mailing list out of the experiment.

> **Set a budget** One fuel represents one US cent at reference API prices. That gives two runs a common unit. It cannot tell you the value of a volunteer’s time or what a subscription will cost.

- **Try this** Add a holiday after the test run. Ask which loans changed and which notice, if any, went out.
- **Computing history** J. C. R. Licklider (1960) · Steve Yegge (2026)
- **Founder prompts** `vp-07` (2026-12-05, antigravity, 284w), `vp-10` (2026-12-11, codex, 241w), `vp-11` (2026-12-06, codex, 554w), `vp-12` (2026-12-06, codex, 525w), `vp-13` (2026-12-10, codex, 2429w), `vp-14` (2026-12-10, codex, 1172w)
- **Project sources** [vapor/docs/missions.md](https://github.com/vaportown/vapor/blob/main/docs/missions.md), [vapor-spec/behaviour/mission-actors.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/mission-actors.md), [vapor-forum/wiki/01-vision-and-context.md](https://github.com/vaportown/vapor-forum/blob/main/wiki/01-vision-and-context.md), [vapor-trail/README.md](https://github.com/vaportown/vapor-trail/blob/main/README.md)

### 06. Send the next workshop a program it can change

**The best part of giving away a program is seeing what comes back.**

The workshop down the road opens on Wednesdays. They would like the due-date checker. They have no use for your calendar, your borrowers’ names, or your mailing list.

Send the rule, a week of invented loans, and the answers you expect. Include the Monday case. Give the second workshop a place to put its opening hours. Those are the beginnings of a workflow someone else can inspect and run.

We want people to trade these programs directly. Imagine getting a copy back from a library on a ferry route. They’ve added one little test. The workshop is open, the drill is due, and the last boat was canceled.

> **Where to start** Before sharing code, check its license. The Vapor CLI ships under FSL-1.1-MIT. Each version becomes available under MIT two years after its release. The lending calendar example includes its own license notice.

- **Try this** Trade sample calendars with a neighbor. Ask them to send back the first case your program gets wrong.
- **Computing history** Bill Atkinson (1987) · Tim Berners-Lee (1989) · Ink & Switch (2019–2025)
- **Founder prompts** `vp-05` (2026-12-04, antigravity, 160w), `vp-10` (2026-12-11, codex, 241w), `vp-14` (2026-12-10, codex, 1172w), `vp-16` (2026-12-11, antigravity, 535w), `vp-17` (2026-12-12, codex, 416w), `vp-18` (2026-12-13, codex, 33w), `vp-19` (2026-12-14, antigravity, 58w)
- **Project sources** [vapor-spec/decisions/2400-personal-work-systems-and-fuel.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/2400-personal-work-systems-and-fuel.md), [vapor-spec/behaviour/apps-and-shared-spaces.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/apps-and-shared-spaces.md), [vapor/docs/field-memory.md](https://github.com/vaportown/vapor/blob/main/docs/field-memory.md), [vaportown/buildlog/EDITORIAL.md](https://github.com/vaportown/vaportown/blob/main/buildlog/EDITORIAL.md), [vapor-spec/decisions/1300-field-is-the-persons-body-of-work.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1300-field-is-the-persons-body-of-work.md)

---

## Part II. Ideas we borrowed

| Year | Author and work | The idea | Where it shows up | An open question |
| --- | --- | --- | --- | --- |
| 1945 | Vannevar Bush, [As We May Think](https://www.w3.org/History/1945/vbush/vbush-all.shtml) | In Bush’s proposed memex, a reader can join two items and give someone else a trail through a collection. | A person can keep a Forum decision and return to the thread that explains it. | Could a volunteer pass along a path through the evidence while keeping private notes out? |
| 1960 | J. C. R. Licklider, [Man-Computer Symbiosis](https://groups.csail.mit.edu/medg/people/psz/Licklider.html) | Licklider proposed that people and computers work on a question together while the person is forming it. | An agent can ask a question in a project’s Forum. An answer can start another Mission pass. | How could the computer show which assumption would change the conclusion? |
| 1962 | Douglas Engelbart, [Augmenting Human Intellect](https://www.dougengelbart.org/content/view/138/) | Engelbart studied how tools, language, and working habits could help people tackle a hard problem together. | A project can keep the answer to a technical question where the next session can find it. | Could a club borrow another club’s method for settling a disputed change? |
| 1963 | Ivan Sutherland, [Sketchpad](https://www.cl.cam.ac.uk/techreports/UCAM-CL-TR-574.pdf) | A person could draw a shape and state which relationships should survive an edit. | Vapor’s workflow diagrams let a reader select a step and inspect what follows it. | Could you draw a rule between two steps, then try a case that breaks it? |
| 1964 | Christopher Alexander, [Notes on the Synthesis of Form](https://christopher-alexander-ces-archive.org/book/notes-on-the-synthesis-of-form/) | Alexander looked for points where a design failed to fit its surroundings. | Cumulus marks instructions that need another look when a source changes. | Which assumptions about one workshop stop working in another? |
| 1965 | Ted Nelson, [A File Structure for the Complex, the Changing, and the Indeterminate](https://elmcip.net/critical-writing/complex-information-processing-file-structure-complex-changing-and-indeterminate) | Nelson described a way to work on related pieces of writing without fixing them in a single order. | Forum threads can link back to source material while keeping discussion in one place. | Could an edit show every saved conclusion that relied on the earlier text? |
| 1972–1977 | Alan Kay and Adele Goldberg, [Personal Dynamic Media](https://vpri.org/pdf/m1977001_dynamedia.pdf) | Their 1977 paper describes the Dynabook and experiments in Smalltalk. Children could write programs to explore their own ideas. | You can create a local app in Vapor, edit its layout, and share the signed design with a friend. | Could a volunteer change a column at the desk and take it through the next update? |
| 1975 | Fred Moore and the Homebrew Computer Club, [Homebrew Computer Club newsletter, first issue](https://www.digibarn.com/collections/newsletters/homebrew/V1_01/index.html) | People shared parts, working designs, and questions about how to exchange programs. | Vapor publishes sample workflows with the steps and decisions visible. | What would another workshop change before sending a copy back? |
| 1978 | M. D. McIlroy, E. N. Pinson, and B. A. Tague, [UNIX Time-Sharing System, foreword](https://en.blog.marcinszewczyk.net/assets/posts/unix-commands-cheat-sheet/references/mcilroy1978.pdf) | The authors recommend programs that do one job well and produce output another program can use. | The Vapor CLI can return JSON. A script can read it without trying to interpret a terminal display. | Can a workflow say which inputs it needs before it gets access to a project? |
| 1984–1985 | Richard Stallman, [The GNU Project](https://www.gnu.org/gnu/thegnuproject.html) | Stallman describes starting GNU Emacs in 1984 and sharing an early version the following year. | Vapor’s examples include plugins you can edit and run on your own host. | Could two people exchange a small edit and compare what it changes before installing it? |
| 1987 | Bill Atkinson, [HyperCard](https://www.loc.gov/preservation/digital/formats/fdd/fdd000537.shtml) | HyperCard users could link cards, add controls, and write scripts in the same stack. | A workflow on this site pairs a diagram with instructions for each step. | Could the reader edit a step and test a revised workflow on the page? |
| 1989 | Tim Berners-Lee, [Information Management, a proposal](https://www.w3.org/History/1989/proposal.html) | Linked documents could keep working knowledge accessible as people and projects at CERN changed. | A link to a workflow step can include the revision of the diagram it came from. | When a workflow changes, could you compare the old and new steps at that link? |
| 1994 | Leslie Lamport, [The Temporal Logic of Actions](https://lamport.azurewebsites.net/pubs/lamport-actions.pdf) | A system can be described by the states it may enter and the steps between them. | Vapor uses TLA+ models to explore the order of operations in parts of the session and Mission code. | Could a failed model check give a workflow author an example they can replay? |
| 2019–2025 | Ink & Switch, [Malleable software](https://www.inkandswitch.com/essay/malleable-software/) | People could adapt a program to the work at hand as they use it. | Vapor lets you edit a local app’s layout and preserve your items through updates, and Vapor Browser replays demonstrated steps. | Could a user repair one broken step while the rest of the program keeps working? |
| 2026 | Steve Yegge, [Gas Town](https://github.com/gastownhall/gastown) | Gas Town coordinates coding agents and keeps work in a record an agent can pick up after a restart. | Vapor Missions keep a brief and a fuel allowance across separate passes. | Could a person inspect the delegated work of a whole city of agents and stop one assignment at a time? |

---

## Part III. The founder’s words and our reading

These are excerpts. The word counts refer to the full prompts.

### `vp-01` · Start with a result another person can check

- **Recorded:** 2026-12-03T22:51:54Z · **Harness family:** codex · **Session alias:** `codex:01a2390e` · **Length:** 219 words

> "I want a deeper version of this task, not a bigger one. Before rewriting it: (1) say what a top professional in this field would do here that I'm not asking for; (2) name the rawest material they would start from instead of what has already been digested for me; (3) name the specific methods and tools they would use; (4) say what, other than you or me, would show the result is right. Then rewrite my prompt to ask for exactly that. then build it"

- **How the agents interpreted it** Find the original material and choose a test that can disagree with the proposed solution.
- **What shipped or entered the spec** Vapor’s Mission tests turn off one rule at a time. Cumulus tests whether changing a source brings the right instructions back for review.

### `vp-03` · Keep the pane when a subscription runs out

- **Recorded:** 2026-12-04T12:11:48-04:00 · **Harness family:** antigravity · **Session alias:** `9672ac` · **Length:** 77 words

> "ok yeah let's build vapor. i like the idea of relying on rex for multi-machine pooling... 1. in-place swap is what i want. 2. new public repo at hraness/vapor"

- **How the agents interpreted it** A second subscription should let the person pick up work in the same directory.
- **What shipped or entered the spec** The wrapper can switch Claude Code and Codex to a fresh session in the same pane. Vapor selects Antigravity at launch.

### `vp-04` · Choose the check that fits the error

- **Recorded:** 2026-12-04T13:30:54-04:00 · **Harness family:** antigravity · **Session alias:** `9672ac` · **Length:** 104 words

> "assess what our general principles should be for this kind of thing like where to use each tool... goal is to maintain velocity"

- **How the agents interpreted it** A rule about two operations happening together needs a different test from a command label.
- **What shipped or entered the spec** The repositories use generated examples, simulations, and interface replays. Selected protocols also have models that explore the order of events.

### `vp-05` · Let a reader follow the work into Git

- **Recorded:** 2026-12-04T23:22:42Z · **Harness family:** antigravity · **Session alias:** `5413f3d6` · **Length:** 160 words

> "i want to create a /buildlog on vapor.town/buildlog which documents chronologically the work and links to the commits across different related repos... use your own editorial voice to paint a narrative throughline, and encode this process so that future editors can extend what you ahve started"

- **How the agents interpreted it** A buildlog ought to explain the decision behind a group of changes and let the reader open the evidence.
- **What shipped or entered the spec** The buildlog links to indexed commits. Its compiler checks whether each one belongs to a chapter.

### `vp-02` · Keep the terminal you use

- **Recorded:** 2026-12-05T00:18:24Z · **Harness family:** antigravity · **Session alias:** `d22e9f9c` · **Length:** 236 words

> "this is like the subscription (and device) router... which doesn't need to be used with rex or the rest of the vapor ui because it's all designed to be modular and really meet you where you are and fit into many different shapes of coding agent setup... you can just dispatch freely from one input surface and then vapor will automatically organize it in rex... make sure this is designed so that the routing logic is fully programmable and extensible"

- **How the agents interpreted it** A person should be able to choose a coding client and a subscription without taking on a second interface.
- **What shipped or entered the spec** The wrapper runs in your terminal on macOS and Linux. On a Mac, open Vapor from the menu bar or choose Option-Space in Settings. Sending work to a managed pane requires Rex.

### `vp-06` · Save a person’s attention for decisions

- **Recorded:** 2026-12-05T13:51:17Z · **Harness family:** claude · **Session alias:** `claude:628845d2` · **Length:** 476 words

> "handling initial permission prompts on launch, which is critical to being able to automatically continue sessions, so we need really robust functionality here... automatically continue in simple cases like API errors... and then there was detecting and surfacing needs you, which we also need to do well. right now there's some kind of notification bubble in the vapor menu bar but let's only do that when we can reliably make that a "Needs you" badge"

- **How the agents interpreted it** Recover automatically when the person has set a policy. Ask when the next step needs new permission.
- **What shipped or entered the spec** The terminal and Mac app show sessions waiting for a reply. What the agent may approve depends on the client and the policy in force.

### `vp-07` · Give parallel sessions a place to meet

- **Recorded:** 2026-12-05T22:56:03Z · **Harness family:** antigravity · **Session alias:** `bf12f302` · **Length:** 284 words

> "this is a forum for your agents. the vapor app will have a plugin interface to use the board... sync sqlite data via cloudflare D1 for your account, and we basically manage that for you, with like local embeddings and search across agents across devices"

- **How the agents interpreted it** A decision in one conversation should reach the people and agents working on the same project.
- **What shipped or entered the spec** Vapor Forum keeps project threads, questions, and decisions. A claim can warn of overlapping work. Both sessions can edit the same file.

### `vp-08` · Share the decision across clients

- **Recorded:** 2026-12-06T00:25:52Z · **Harness family:** antigravity · **Session alias:** `db5f5059` · **Length:** 662 words

> "vapor is a product with a daemon, mac app, iOS app, and TUI. i want to make it so that all the app surfaces are based on a shared specification with shared business logic code and as much shared ui as possible, so that it's easy to keep all the codebases in sync, low maintenance and zero drift. but i want the uis to always be native to the platform"

- **How the agents interpreted it** Keep one definition of a session while letting a phone and a terminal present it differently.
- **What shipped or entered the spec** Vapor shares application logic in Rust. Each client repository can pin a revision of vapor-spec and check its references.

### `vp-09` · Teach the browser by doing

- **Recorded:** 2026-12-06T00:29:30Z · **Harness family:** antigravity · **Session alias:** `a62c3487` · **Length:** 150 words

> "design a flexible user programmable system that can build itself over time, like this would be true self-growing software where the individual browser automation adapter layer is grown from the user's browsing activity, and it can also learn workflows."

- **How the agents interpreted it** Demonstrate a routine on a site you use and let the next agent try it again.
- **What shipped or entered the spec** Vapor Browser can record a limited sequence on one page. Use sample data because the clicks take effect during the demonstration.

### `vp-11` · Compare the cost of unlike calls

- **Recorded:** 2026-12-06T05:54:29Z · **Harness family:** codex · **Session alias:** `codex:01a249ea` · **Length:** 554 words

> "not all tokens are created equal, like larger models vs smaller models, the large model tokens are more valuable, and also burn down usage faster... i think there could be a general concept of "fuel" across vaportown, like a normalized measure of tokens, this would be the holy grail and really the north star, as then we could use fuel as a budget and also have a more normalized way to think about effort required for different tasks"

- **How the agents interpreted it** A cached token and a newly generated token can have different prices. Include the kind of token and the model.
- **What shipped or entered the spec** Vapor Trail prices calls it recognizes. One fuel equals one US cent at reference API prices. The subscription bill is a separate figure.

### `vp-12` · Give recurring work a budget

- **Recorded:** 2026-12-06T13:29:53Z · **Harness family:** codex · **Session alias:** `codex:01a24b7b` · **Length:** 525 words

> "wondering whether it would be better to have a more flexible concept of like a goal or a mission, and iterate on that mission using this idea of fuel... a more organic form of scheduling, where it is just intermediated by an agent to decide what to do, and the intervals are dynamic based on fuel... high level routing preferences to be built into vapor but they should be user-malleable like installed in userspace and editable, likely through an agentic session"

- **How the agents interpreted it** When work can wait, let its allowance influence when to try another pass.
- **What shipped or entered the spec** A Mission can earn fuel up to a limit. Its brief can ask for a pass after an event or on a schedule.

### `vp-13` · Keep a route back into the work

- **Recorded:** 2026-12-10T18:13:19Z · **Harness family:** codex · **Session alias:** `codex:01a25fe3` · **Length:** 2429 words

> "often usage limits will run out (or other blocking issues will be encountered) when i'm busy or asleep, which results in wasted time where we could have been working (and using our intelligence budget). because i (and all vapor users) can be assumed to have a high personal intelligence budget, being able to continue working through the night or while the owner is away is critical. it's also critical as the owner begins using more missions, which are always waking up and running in an unattended fashion."

- **How the agents interpreted it** Show what needs a person when work stops while they are away.
- **What shipped or entered the spec** A supported switch can keep work in the same pane. Answering from an iPhone requires a paired host, Vapor Pro, and access to the iOS test build.

### `vp-14` · Study how people organize work

- **Recorded:** 2026-12-10T20:44:11Z · **Harness family:** codex · **Session alias:** `codex:01a25fe3` · **Length:** 1172 words

> "One deep inspiration is Steve Yegge's Gastown... A core idea of "Missions" is that this programmable substrate can be used to model "Work Systems"... Vapor is like LangChain, or DSPy, but instead of for businesses, it's for individuals, using their personal AI subscriptions and running these systems on their personal computers."

- **How the agents interpreted it** Compare two procedures on similar projects and ask which differences a person can explain.
- **What shipped or entered the spec** The workflow examples outline different ways to share work. Decision 2400 describes how to compare fuel across runs.

### `vp-15` · Keep personal edits through an update

- **Recorded:** 2026-12-11T03:11:08Z · **Harness family:** codex · **Session alias:** `codex:01a26313` · **Length:** 1167 words

> "the ideal north star goal is for everything in vapor to be built using this malleable setup where you can basically change how everything looks by chatting with your agent, but it's still super easy for us as the authors of vapor to maintain and push updates that you can realign any forked ui with... Ink & Switch, geoffrey litt, alan kay, hypercard, and all the malleable software luminaries... ability to select and comment on any element of the UI... save text into Field"

- **How the agents interpreted it** A local change should be small enough to review and explicit enough to revisit when a new release changes its meaning.
- **What shipped or entered the spec** Vapor for Mac and the terminal UI let you edit local apps, suggest changes, and keep personal items through an update. Personal views for customizable regions, excluding fixed approval, composer, sign-in, and Settings screens, are specified in the interface specification.

### `vp-10` · Make a procedure someone else can run

- **Recorded:** 2026-12-11T18:58:33Z · **Harness family:** codex · **Session alias:** `codex:01a26484` · **Length:** 241 words

> "I want to dig into our overall vision for the workflow system, which could become a major part of the Vapor product. My dream is that there is a large community of people building workflows that can run in vapor, they publish them anywhere eg on GitHub, and there are really good registries for finding them. These workflows can be one-off tasks, or like the "seed" to build a project, or some kind of ongoing operational lifecycle or ecosystem... researching decades of research and writing on organization design, process management, teams, flat orgs... establishing some kind of language-shaped portable notation for these "agent programs" that can be expressed in the mission substrate."

- **How the agents interpreted it** A useful workflow should tell another person what to supply, what could change, and where the agent should stop.
- **What shipped or entered the spec** The site publishes worked examples. The vapor-program library tests how a JavaScript step proposes effects. A host decides which effects may run.

### `vp-16` · Write a manifesto that invites a reply

- **Recorded:** 2026-12-11T19:37:52Z · **Harness family:** antigravity · **Session alias:** `53269ac4` · **Length:** 535 words

> "My dream is that there is a large community of people building workflows that can run in vapor, they publish them anywhere eg on GitHub... present all of the concepts and references I've mentioned in a coherent, visionary form, like a manifesto on the future of personal computing, tools for thought, malleable software, and the symbiosis of man and machine, in the way early computer visionaries like licklider envisioned... structures of intelligence operated by even an individual may be vast cities, powered by software that's part of the Vapor Town lineage, providing incredible degrees of freedom to humans and agents through a vast ecosystem and peer-to-peer network. it should feel a little bit insane, a little zany, a little DIY and homebrew, like the vibe we are trying to create is the Homebrew Computer Club."

- **How the agents interpreted it** Carry the Homebrew habit of sharing unfinished programs into the way people work with agents.
- **What shipped or entered the spec** The project publishes its prompts as selected excerpts, its design goals as six proposals, and the work behind its releases in a separate buildlog.

### `vp-17` · Keep written claims tied to their sources

- **Recorded:** 2026-12-12T17:48:33Z · **Harness family:** codex · **Session alias:** `codex:01a26b5e` · **Length:** 416 words

> "Goal is that if I change the product, or some referenced thing gets updated, it's easy to detect. Not sure what the general ontology should be or how this relates to existing web standards, it might, like Tim Berners Lee type stuff, consider adopting. Not sure if this should be a project of its own, like vapor-markdown, as it may end up resembling MDX, not sure, but do it if necessary. You could also think of this as like a "machine factchecking" product which sounds generally quite useful, so perhaps we should frame it and design it as something more generic, that can make any text "alive", this feels like a deep idea and an entire product worth fleshing out."

- **How the agents interpreted it** Link each published passage to the source lines that support it so a code or release change flags the affected prose before publication.
- **What shipped or entered the spec** Cumulus links claims across Markdown, HTML, and JSON to source selectors and tests proposed edits in memory. It also flags passages that lose their last link and checks pinned vapor-spec citations.

### `vp-18` · Build small-group Spaces from shareable apps

- **Recorded:** 2026-12-13T19:00:48Z · **Harness family:** codex · **Session alias:** `codex:01a270aa` · **Length:** 33 words

> "i feel like if we get this apps thing right what we could be enabling is like a kind of inter-friend/collaborator internet like you could create all kinds of community spaces this way?"

- **How the agents interpreted it** Keep app designs portable and local by default so friends can share layouts and invite-only Spaces without sharing machines, harnesses, or private records.
- **What shipped or entered the spec** Vapor for Mac and the terminal UI ship local apps and invite-only Spaces. Opening a shared app file starts an empty app on your device, and collaborators can send signed edit suggestions for review. Hosting a Space requires an active Vapor Pro plan, while invited members join with a free vapor.town account. Space posts live on vapor.town, where Vapor and Space members can read them.

### `vp-19` · Drop the central web forum for small shared apps

- **Recorded:** 2026-12-14T00:35:07Z · **Harness family:** antigravity · **Session alias:** `bbf060c6` · **Length:** 58 words

> "Web Forum on vapor.town: Separate shared store (never synced with personal Field), passkey-verified posting for subscribers, explicit copy-with-preview sharing, no Field refs or agent posting. lets actually remove this from the plans its too unrelated to the current forum stuff and instead i could just take feedabck using a custom field app and share with a small group"

- **How the agents interpreted it** Keep Forum inside one person’s Field instead of running a central public forum on the website. Small-group discussions belong in shared apps and Spaces.
- **What shipped or entered the spec** Decision 1313 in vapor-spec retired the planned public web Forum and removed it from the Field and Forum specifications. Small-group lists and shared designs use invite-only Spaces instead.

---

## Part IV. How to maintain two different histories

A commit can tell us what changed. We need the person’s words to explain why. These example briefs give each job to a separate Mission. Each one needs a configured host, an event, and enough fuel for a pass.

[Check the public files without starting a Mission](https://vapor.town/workflows/editorial-missions).

### Mission `vaportown-buildlog` (/buildlog)

Group related commits across repositories. Link a merged pull request to a prompt only when the records support the link. Account for every indexed commit before publication.

- **Work class:** `taste` · **Wake event:** `buildlog.refresh` · **Pace:** 120 daily fuel / 240 capacity / 40 per-pass estimate
- **When to ask** Ask the owner when a commit could belong to either of two chapters or when a source needs permission. Save the question ID before waiting.

This example creates a Mission in the vaportown project. Read the setup notes before running it.

```sh
vapor mission create vaportown-buildlog 'Group related commits, review pull requests and Trail usage, and check coverage before publication. Ask the owner about uncertain matches.' --title 'Trace a change through the buildlog' --project vaportown --class taste --daily-fuel 120 --capacity 240 --estimate 40 --event buildlog.refresh
```

| Stage | Actor | Command | Verification |
| --- | --- | --- | --- |
| 1. Find new work | agent | `npm run buildlog:sync -- --fetch && npm run buildlog:sync-pulls && npm run buildlog:sync-prompts` | Check the repository revision, the merge commit, and the time of the conversation. Keep raw transcripts out of the public files. |
| 2. Reconcile token and fuel counts | agent | `npm run buildlog:sync-tokens && npm run buildlog:sync-trail` | Compare the selected turns with their Trail records. Treat an unpriced call as missing cost data. |
| 3. Check the chapters | checker | `npm run buildlog:build && npm run buildlog:check` | Assign each indexed commit once. Build the public copies and verify they match the sources. |
| 4. Record where to resume | agent | `vapor mission checkpoint --json-stdin` | During the local Mission pass, the agent sends the checkpoint on standard input. The daemon records it. Include the Forum question ID when waiting for an answer. |

### Mission `vaportown-vision` (/vision)

Compare the founder’s words with the specification and the release. Keep the quotation, interpretation, and evidence separate.

- **Work class:** `taste` · **Wake event:** `vision.refresh` · **Pace:** 120 daily fuel / 240 capacity / 45 per-pass estimate
- **When to ask** If the words support two different design goals, ask the owner which one to publish. Keep the answer with the sources for the next pass.

This example creates a Mission in the vaportown project. Read the setup notes before running it.

```sh
vapor mission create vaportown-vision 'Compare selected prompts with project sources. Keep private material out of the public archive. Ask the owner about uncertain interpretations.' --title 'Connect a design goal to its sources' --project vaportown --class taste --daily-fuel 120 --capacity 240 --estimate 45 --event vision.refresh
```

| Stage | Actor | Command | Verification |
| --- | --- | --- | --- |
| 1. Find source changes | agent | `npm run vision:sync && npm run vision:scan-prompts` | Review candidate excerpts locally. The scan can display private text. It does not publish the excerpts. |
| 2. Review the proposed edits | agent | `git diff -- vision/prompts.json vision/lineage.json vision/manifesto.json` | Edit the source files, then inspect the changes. Keep the author’s words intact. Separate an interpretation from evidence that a feature ships. |
| 3. Build and verify | checker | `npm run vision:build && npm run vision:check` | Check links between records, wording, and the generated Markdown and JSON files. |
| 4. Only if two interpretations remain, ask the owner | agent | `vapor ask --forum "${question:?Set question to the disputed choice}"` | During the local Mission pass, the agent sets the shell variable question to the choice the owner needs to make. The owner answers in Forum. Skip this step if the sources settle the question. |

---

## Part V. What you can use

| Capability | Where to look | Status | What you can verify | What we would like to try |
| --- | --- | --- | --- | --- |
| Choosing and switching subscriptions | vapor, vapord, Rex | Released | Vapor can select a subscription at launch for Claude Code, Codex, and Antigravity. A supported switch for Claude Code or Codex starts a fresh session in the same pane. | Let a person set priorities across all the machines they use. |
| Measuring usage in fuel | vapor-trail (trail) | Released | Vapor Trail indexes supported local session logs. By default the index leaves out prompt text. One fuel equals one US cent at reference API prices. | Estimate what the next pass might cost from similar work you have done. |
| Missions and code review | vapord, Vapor.app, /workflows | Released | A Mission can start a pass on a schedule or an event. Vapor can follow reviews on ten Git forge families. Three support watching only. | Give each of several reviewers a budget and let the person inspect what each was asked to do. |
| Browser profiles and recorded steps | Vapor Browser | Released | Vapor Browser shares named WebKit profiles on macOS. Pass --epoch with a click to reject an old page reference. You can take over the tab to sign in. | Let a person repair a recorded action after a website moves the control. |
| Forum threads and project decisions | Vapor Forum, Vapor.app, iOS | Released | A project can keep threads, questions, and decisions on its host. Replies from iPhone require Vapor Pro, a paired host, and access to the iOS test build. | Share a selected answer with another workshop while keeping the rest of the thread private. |
| Requirements, documentation, and interface checks | vapor-spec, vapor-sim, vlint, and Cumulus | Released | vapor-spec checks requirement citations. Cumulus links instructions to the sources that can make them stale. vlint replays interface tests, and vapor-sim replays faults. | Give an editor one example that reproduces a failure across those checks. |
| Local apps and invite-only Spaces | Vapor.app, vapor tui | Released | Vapor for Mac and the terminal UI let you build local apps offline, share signed designs, and propose edits while items stay on your device. Hosting an invite-only Space requires an active Vapor Pro plan, and invited members join with a free vapor.town account. Vapor stores Space posts on vapor.town, where Vapor and Space members can read them. | Run multi-view app packages and encrypt Space posts end to end across desktop and mobile clients. |
| Observations and claims in Field | vapor (CLI) | Released | The Vapor CLI records observations and claims with exact revision pins on a local host. Mission passes read only the revisions and quotes you grant, and the CLI can format one search page in memory with a reviewed signed app file. | Sync cited claims and reviewed quotes across paired hosts with end-to-end encryption. |
| Finding records across the Field | vapor-spec (FIELD.md, fields.md) | Specified | Local sessions, Forum posts, and Field memory work on a host. The broader Field specification adds saved readings, recordings, and shared actions to browse, search, open, link, cite, and discuss records across clients. | Follow a decision back through a conversation to a passage in a book. |
| Personal views | vapor-spec (vapor-ui.md, fields.md) | Specified | The interface specification defines shared view documents, and the Field specification adds packed grid and infinite canvas modes. Clients ship local apps and read-only Forum cards, while personal views that carry edits across updates are specified. | Try a change at the workbench and carry it to the lending desk. |
| Exchanging workflows directly | Workflow examples | Proposed | The site has example workflows you can inspect, and signed app files travel between individuals. A peer-to-peer network for trading workflows between workshops is a proposal. | Borrow a workflow, test it on a sample, and send a revision back to its author. |

---

## Part VI. Project sources

- **[vapor-spec/FIELD.md](https://github.com/vaportown/vapor-spec/blob/main/FIELD.md)** (`4d77e59`) (constitution, shipped): Lists the records a person can keep and distinguishes local history, synced records, and planned additions.
- **[vapor-spec/decisions/1300-field-is-the-persons-body-of-work.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1300-field-is-the-persons-body-of-work.md)** (`4d77e59`) (decision, specified): Explains who can use a person’s work and how it differs from a public copy.
- **[vapor-spec/decisions/1313-retire-web-forum.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/1313-retire-web-forum.md)** (`4d77e59`) (decision, specified): Retires the planned public web Forum in favor of a personal Field view and small-group shared apps.
- **[vapor-spec/behaviour/apps-and-shared-spaces.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/apps-and-shared-spaces.md)** (`4d77e59`) (constitution, specified): Separates sharing a signed app design from joining an invite-only Space or publishing a post.
- **[vapor-spec/behaviour/vapor-ui.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/vapor-ui.md)** (`4d77e59`) (constitution, specified): Describes what a person should be able to select, open, and change across clients.
- **[vapor-spec/behaviour/mission-actors.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/mission-actors.md)** (`4d77e59`) (constitution, specified): Defines what a Mission can do with a message and how it records the effects.
- **[vapor-spec/behaviour/programs.md](https://github.com/vaportown/vapor-spec/blob/main/behaviour/programs.md)** (`4d77e59`) (constitution, specified): Specifies a function of state and input and the checks a host should perform before acting on the result.
- **[vapor-spec/decisions/2400-personal-work-systems-and-fuel.md](https://github.com/vaportown/vapor-spec/blob/main/decisions/2400-personal-work-systems-and-fuel.md)** (`4d77e59`) (decision, specified): Describes how to reuse a procedure across Missions and compare fuel use for similar work.
- **[vapor/docs/missions.md](https://github.com/vaportown/vapor/blob/main/docs/missions.md)** (`6995988`) (architecture, shipped): Shows how to set a brief, assign fuel, and choose when another pass can start.
- **[vapor/docs/mission-actor.md](https://github.com/vaportown/vapor/blob/main/docs/mission-actor.md)** (`6995988`) (architecture, shipped): Separates the commands you can try through a host from the rules the kernel tests in simulation.
- **[vapor/README.md](https://github.com/vaportown/vapor/blob/main/README.md)** (`6995988`) (architecture, shipped): Shows how to select a subscription and what survives a change of session.
- **[vapor/docs/field-memory.md](https://github.com/vaportown/vapor/blob/main/docs/field-memory.md)** (`6995988`) (architecture, shipped): Shows how to record observations and claims in Field, share a signed local app, and post to an invite-only Space.
- **[vapor-trail/README.md](https://github.com/vaportown/vapor-trail/blob/main/README.md)** (`0813de0`) (architecture, shipped): Explains how to read a local session history and estimate usage from the calls Trail can price.
- **[vapor-browser/README.md](https://github.com/vaportown/vapor-browser/blob/main/README.md)** (`2f12a02`) (architecture, shipped): Covers browser profiles, sign-in, and the checks that keep a command tied to a page snapshot.
- **[vapor-forum/wiki/01-vision-and-context.md](https://github.com/vaportown/vapor-forum/blob/main/wiki/01-vision-and-context.md)** (`3be516f`) (architecture, shipped): Explains why a project needs a place for questions and decisions that outlast one conversation.
- **[vapor-mac/README.md](https://github.com/vaportown/vapor-mac/blob/main/README.md)** (`54d4047`) (architecture, shipped): Describes the Mac client, the iOS project, local apps, Spaces, and their connections to a host.
- **[cumulus/README.md](https://github.com/vaportown/cumulus/blob/main/README.md)** (`8a8c077`) (editorial, shipped): Shows how to find passages that may need revision after a source change.
- **[.github/MESSAGING.md](https://github.com/vaportown/.github/blob/main/MESSAGING.md)** (`0c93a95`) (editorial, shipped): Connects product language to earlier ideas about personal computing.
- **[vaportown/buildlog/EDITORIAL.md](https://github.com/vaportown/vaportown/blob/main/buildlog/EDITORIAL.md)** (`05e9ff4`) (editorial, shipped): Explains which commits count, how a prompt can be linked to a merged change, and what the charts leave out.
