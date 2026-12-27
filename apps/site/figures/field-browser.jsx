// The Hosted Field reader runs against a public fixture without sign-in, storage, or network access.
import { render } from 'preact';
import { createPortal } from 'preact/compat';
import { useState } from 'preact/hooks';
import { Download, Reader, Time } from '../../web/src/routes/FieldReader';
import { sampleBoard } from './field-board.mjs';

const board = sampleBoard();
const questions = [
  ['mission.stop', 'Why did the mission wait?'],
  ['session.switch', 'Where did my queued prompt go?'],
  ['field.reserve', 'Who can close a reservation?'],
];
const sidebar = document.getElementById('field-questions');
const sample = document.getElementById('field-sample');

function Example() {
  const [view, show] = useState({ topic: '', key: 0 });
  function investigate(topic) {
    show({ topic, key: view.key + 1 });
    requestAnimationFrame(() => {
      sample.querySelector('.hf-list')?.focus({ preventScroll: true });
      sample.scrollIntoView({ block: 'nearest' });
    });
  }
  return <>
    {createPortal(<>
      <span>Try the sample board</span>
      {questions.map(([topic, text]) =>
        <button type="button" key={topic} onClick={() => investigate(topic)}>{text}<span aria-hidden="true">↗</span></button>)}
    </>, sidebar)}
    <Reader key={view.key} initialTopic={view.topic} current={board} boards={[board]} />
    <div className="hf-row hf-meta">
      <span>Saved <Time ms={board.updatedAtMs} /></span>
      <Download entries={board.entries} />
    </div>
  </>;
}

// Keep the static list and its source links usable if the script fails to load or render.
const root = document.createElement('div');
root.className = 'hf-stack';
render(<Example />, root);
sample.querySelector('.hf-static').replaceWith(root);
