// Synthetic records. Each link points into the same public release.
// spec[ref field.excludes.raw-files]
function pair(topic, path, time, decision, evidence, lines, test = lines) {
  const file = 'crates/' + path;
  function record(kind, text, link, minutes) {
    const reference = link.startsWith('#') ? path + link : link;
    const source = 'https://github.com/vaportown/vapor/blob/v0.8.13/crates/' + reference;
    const at = Date.parse('2026-12-22T' + time + ':00Z') / 1000 - minutes * 60;
    return { kind, topic, file, text, source, at };
  }
  return [record('decision', decision, lines, 0), record('note', evidence, test, 7)];
}

// Keep the fixture out of the Worker, which imports only the contact form from pricing.
export function sampleBoard() {
  return {
    id: 'fb99b600-d5bc-4441-8084-726482756999',
    name: 'Building Vapor', version: 3, updatedAtMs: Date.parse('2026-12-22T16:50:00Z'),
    entries: [
      ...pair('mission.stop', 'vapor-core/src/missions/stop.rs', '16:42',
        'Wait for the manager to read the last worker result.',
        'A worker reported a failed release check after “done.”',
        '#L358-L378', 'vapor-core/src/missions/stop_tests.rs#L582-L622'),
      ...pair('pr.merge', 'vapord/tests/landings/mod.rs', '16:04',
        'Keep watch-only mode if an agent registers the PR again.',
        'A draft or a hold label blocks a merge even if checks pass.',
        '#L895-L944'),
      ...pair('session.switch', 'vapor-core/src/rotation.rs', '15:13',
        'Check the original session again before switching logins.',
        'The quota renewed. The queued prompt stayed in place.',
        '#L514-L558'),
      ...pair('field.reserve', 'vapor-store/src/field/tests.rs', '14:22',
        'Close your own reservation by work number. A file can change hands.',
        'One agent came back after its hour expired. A second agent had already reserved the file.',
        '#L76-L96'),
      ...pair('handoff.cleanup', 'vapord/src/handoffs.rs', '13:12',
        'Keep the last complete copy of a conversation when removing old handoffs.',
        'The handoff was 15 days old, but the original conversation was cut short.',
        '#L177-L201'),
      ...pair('usage.forecast', 'vapor-core/src/usage_outlook/tests.rs', '11:37',
        'Leave the rate blank until we have enough history to measure it.',
        'One reading tells us nothing about speed. Two unchanged readings three hours apart give a rate of zero.',
        '#L678-L701'),
      ...pair('field.ask', 'vapor-field/tests/standalone.rs', '10:21',
        'Suggest the current decision and keep its source link.',
        'The upload rule changed. A search for the retry policy should leave out the instruction to retry at once.',
        '#L98-L143'),
    ],
  };
}
