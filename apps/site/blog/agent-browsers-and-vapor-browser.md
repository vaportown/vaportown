# Which agents should share a browser sign-in?

Vapor Browser

Three agents test a staging site. Two need the same sign-in. The third needs to see what a visitor sees before signing in.

One agent checks the release page on staging. A second checks the settings page. A third opens a link from an invitation email to see what a new visitor would see.

You give each agent its own tab. All three report success. Then a teammate opens the invitation and lands on a sign-in screen that none of the agents mentioned.

## Start with the visitor’s state {#the-multi-agent-browser-dilemma}

In [Vapor Browser](/browser), tabs in the same profile share site data. The first agent’s sign-in can change the result of the third agent’s test. A different tab gives the third agent a different page to navigate. It can also give that agent the same signed-in view.

Write down the expected starting state for each check before opening the pages.

```text
Release page    Work     signed in
Settings        Work     signed in
Invitation      Visitor  signed out
```

Work and Visitor are example profile names. Use a fresh profile for Visitor. Before testing the invitation, open a page that would show the signed-in person’s name. If it does, you’ve caught the mix-up before using the link.

## Hand the tab to the right person {#inside-vapor-browser}

When the first agent needs a sign-in, take over the tab. Check the site and profile in the window, sign in yourself, and choose **Return to agent**. Cancel the request if the agent opened the wrong environment.

You can rehearse that exchange on [a page that needs no sign-in](/browser#guide). Check that the agent waits while you have the tab and reports the heading “Example Domain” after you return it.

## One more thing the agents share {#where-vapor-browser-stops}

Suppose the settings test changes the display name. The release page might show the new name after a reload. Separate profiles won’t isolate two people who use the same identity on the server.

For parallel read-only checks, one sign-in can save time. For a test that changes settings, use separate test identities or run the checks in sequence. For a single invitation, opening the link yourself in a fresh browser profile may be all you need.
