------------------------ MODULE DjSessionOwnership ------------------------
EXTENDS Naturals
(*
Bounded model of Vapor Music's multi-tab audio ownership, frozen-tab takeover,
audio interruption release, and idempotent DJ submission protocol
(apps/web/music/open/dj-session.mjs, dj-desk.mjs, and app.mjs).

Models two browser tabs (`tabA`, `tabB`) and a passive submission courier:
- On mobile WebKit (Safari and Chrome on iOS), switching away from `tabA` can
  leave `tabA` background-frozen (`tabA = "frozen"`) without firing `pagehide`,
  or can interrupt `tabA`'s AudioContext (`tabA = "interrupted"`), while Web
  Locks remain held by `tabA`.
- When the listener presses Play in `tabB`, `tabB` unlocks its AudioContext on
  the gesture, probes any existing lock holder, queues its score when the owner
  is live and responsive, or takes over ownership (`steal: true`) with an
  eviction fence when the previous holder is frozen or unresponsive.
*)

CONSTANTS
    AllowUnresponsiveTakeover,
    ReleaseOnAudioInterrupt,
    FenceEvictedOwnerOnWake,
    SupersedeAutoDeckOnExplicitSubmit

VARIABLES
    lockHolder,
    sessionEpoch,
    ownerEpochA,
    tabA,
    tabB,
    deckSlotA,
    playOutcomeB,
    courierOutcome,
    rejectedDeckWas,
    receiptStored

vars == <<lockHolder, sessionEpoch, ownerEpochA, tabA, tabB,
          deckSlotA, playOutcomeB, courierOutcome, rejectedDeckWas, receiptStored>>

Init ==
    /\ lockHolder = "A"
    /\ sessionEpoch = 1
    /\ ownerEpochA = 1
    /\ tabA = "playing"
    /\ tabB = "idle"
    /\ deckSlotA = "none"
    /\ playOutcomeB = "idle"
    /\ courierOutcome = "idle"
    /\ rejectedDeckWas = "none"
    /\ receiptStored = "none"

\* Auto-DJ on Tab A queues a speculative next track ahead of the outro.
AutoQueueOnA ==
    /\ tabA = "playing"
    /\ lockHolder = "A"
    /\ deckSlotA = "none"
    /\ deckSlotA' = "auto"
    /\ UNCHANGED <<lockHolder, sessionEpoch, ownerEpochA, tabA, tabB,
                   playOutcomeB, courierOutcome, rejectedDeckWas, receiptStored>>

\* Backgrounding Tab A on mobile WebKit freezes its event loop while retaining its Web Lock.
FreezeTabAInBackground ==
    /\ tabA = "playing"
    /\ tabA' = "frozen"
    /\ UNCHANGED <<lockHolder, sessionEpoch, ownerEpochA, tabB,
                   deckSlotA, playOutcomeB, courierOutcome, rejectedDeckWas, receiptStored>>

\* OS audio interruption (incoming call, Siri, lock screen) suspends Tab A's AudioContext.
InterruptTabAAudio ==
    /\ tabA = "playing"
    /\ tabA' = "interrupted"
    /\ IF ReleaseOnAudioInterrupt
       THEN /\ lockHolder' = IF lockHolder = "A" THEN "none" ELSE lockHolder
            /\ ownerEpochA' = 0
            /\ deckSlotA' = "none"
       ELSE UNCHANGED <<lockHolder, ownerEpochA, deckSlotA>>
    /\ UNCHANGED <<sessionEpoch, tabB, playOutcomeB, courierOutcome, rejectedDeckWas, receiptStored>>

\* Listener explicitly presses Play in foreground Tab B.
DeliberatePlayOnB ==
    /\ playOutcomeB = "idle"
    /\ sessionEpoch < 3
    /\ CASE lockHolder = "none" ->
            /\ lockHolder' = "B"
            /\ sessionEpoch' = sessionEpoch + 1
            /\ tabB' = "playing"
            /\ playOutcomeB' = "playingLocally"
            /\ UNCHANGED <<ownerEpochA, tabA, deckSlotA, courierOutcome, rejectedDeckWas, receiptStored>>
         [] lockHolder = "A" /\ tabA = "playing" ->
            IF deckSlotA = "none" \/ (SupersedeAutoDeckOnExplicitSubmit /\ deckSlotA = "auto")
            THEN /\ deckSlotA' = "explicit"
                 /\ playOutcomeB' = "queuedOnOwner"
                 /\ UNCHANGED <<lockHolder, sessionEpoch, ownerEpochA, tabA, tabB, courierOutcome, rejectedDeckWas, receiptStored>>
            ELSE /\ playOutcomeB' = "rejectedDeckFull"
                 /\ rejectedDeckWas' = deckSlotA
                 /\ UNCHANGED <<lockHolder, sessionEpoch, ownerEpochA, tabA, tabB, deckSlotA, courierOutcome, receiptStored>>
         [] lockHolder = "A" /\ tabA \in {"frozen", "interrupted"} ->
            IF AllowUnresponsiveTakeover
            THEN /\ lockHolder' = "B"
                 /\ sessionEpoch' = sessionEpoch + 1
                 /\ tabB' = "playing"
                 /\ playOutcomeB' = "playingLocally"
                 /\ UNCHANGED <<ownerEpochA, tabA, deckSlotA, courierOutcome, rejectedDeckWas, receiptStored>>
            ELSE /\ playOutcomeB' = "failedSilent"
                 /\ UNCHANGED <<lockHolder, sessionEpoch, ownerEpochA, tabA, tabB, deckSlotA, courierOutcome, rejectedDeckWas, receiptStored>>
         [] OTHER ->
            UNCHANGED vars

\* Frozen Tab A wakes up later after Tab B may have usurped the lock.
WakeFrozenTabA ==
    /\ tabA = "frozen"
    /\ IF FenceEvictedOwnerOnWake /\ lockHolder # "A"
       THEN /\ tabA' = "paused"
            /\ ownerEpochA' = 0
            /\ deckSlotA' = "none"
       ELSE /\ tabA' = "playing"
            /\ UNCHANGED <<ownerEpochA, deckSlotA>>
    /\ UNCHANGED <<lockHolder, sessionEpoch, tabB, playOutcomeB, courierOutcome, rejectedDeckWas, receiptStored>>

\* Passive `?submit=1` courier link targets session 1 (never steals audio).
CourierSubmitScore1 ==
    /\ sessionEpoch <= 3
    /\ IF lockHolder = "A" /\ ownerEpochA = 1 /\ tabA = "playing"
       THEN IF receiptStored = "none"
            THEN IF deckSlotA = "none" \/ (SupersedeAutoDeckOnExplicitSubmit /\ deckSlotA = "auto")
                 THEN /\ deckSlotA' = "explicit"
                      /\ receiptStored' = "score1"
                      /\ courierOutcome' = "queued"
                      /\ UNCHANGED rejectedDeckWas
                 ELSE /\ courierOutcome' = "rejectedBusy"
                      /\ rejectedDeckWas' = deckSlotA
                      /\ UNCHANGED <<deckSlotA, receiptStored>>
            ELSE IF receiptStored = "score1"
                 THEN /\ courierOutcome' = "queued"
                      /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
                 ELSE /\ courierOutcome' = "conflict"
                      /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
       ELSE IF lockHolder # "A" \/ ownerEpochA # 1
            THEN /\ courierOutcome' = "stale"
                 /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
            ELSE /\ courierOutcome' = "unconfirmed"
                 /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
    /\ UNCHANGED <<lockHolder, sessionEpoch, ownerEpochA, tabA, tabB, playOutcomeB>>

CourierSubmitConflict ==
    /\ sessionEpoch <= 3
    /\ IF lockHolder = "A" /\ ownerEpochA = 1 /\ tabA = "playing"
       THEN IF receiptStored = "none"
            THEN IF deckSlotA = "none" \/ (SupersedeAutoDeckOnExplicitSubmit /\ deckSlotA = "auto")
                 THEN /\ deckSlotA' = "explicit"
                      /\ receiptStored' = "score2"
                      /\ courierOutcome' = "queued"
                      /\ UNCHANGED rejectedDeckWas
                 ELSE /\ courierOutcome' = "rejectedBusy"
                      /\ rejectedDeckWas' = deckSlotA
                      /\ UNCHANGED <<deckSlotA, receiptStored>>
            ELSE IF receiptStored = "score2"
                 THEN /\ courierOutcome' = "queued"
                      /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
                 ELSE /\ courierOutcome' = "conflict"
                      /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
       ELSE IF lockHolder # "A" \/ ownerEpochA # 1
            THEN /\ courierOutcome' = "stale"
                 /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
            ELSE /\ courierOutcome' = "unconfirmed"
                 /\ UNCHANGED <<deckSlotA, rejectedDeckWas, receiptStored>>
    /\ UNCHANGED <<lockHolder, sessionEpoch, ownerEpochA, tabA, tabB, playOutcomeB>>

Next ==
    \/ AutoQueueOnA
    \/ FreezeTabAInBackground
    \/ InterruptTabAAudio
    \/ DeliberatePlayOnB
    \/ WakeFrozenTabA
    \/ CourierSubmitScore1
    \/ CourierSubmitConflict

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ lockHolder \in {"none", "A", "B"}
    /\ sessionEpoch \in 1..3
    /\ ownerEpochA \in 0..1
    /\ tabA \in {"playing", "frozen", "interrupted", "paused"}
    /\ tabB \in {"idle", "playing"}
    /\ deckSlotA \in {"none", "auto", "explicit"}
    /\ playOutcomeB \in {"idle", "playingLocally", "queuedOnOwner", "rejectedDeckFull", "failedSilent"}
    /\ courierOutcome \in {"idle", "queued", "rejectedBusy", "conflict", "stale", "unconfirmed"}
    /\ rejectedDeckWas \in {"none", "auto", "explicit"}
    /\ receiptStored \in {"none", "score1", "score2"}

\* Never two live tabs playing audio simultaneously.
AtMostOneAudibleOwner ==
    ~(tabA = "playing" /\ tabB = "playing")

\* Pressing Play in a foreground tab never strands the listener in silence due to a frozen background tab.
DeliberatePlayProducesSoundOrQueues ==
    playOutcomeB # "failedSilent"

\* An interrupted AudioContext immediately releases cross-tab ownership.
NoInterruptedLockRetention ==
    tabA = "interrupted" => lockHolder # "A"

\* Speculative ahead-of-time auto-DJ tracks never block an explicit listener or agent submission.
ExplicitSubmissionSupersedesAutoDeck ==
    rejectedDeckWas # "auto"

=============================================================================
