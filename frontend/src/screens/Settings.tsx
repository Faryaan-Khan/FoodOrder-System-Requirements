import { Link } from 'react-router';
import { paths } from '../app/paths';
import { setMotionSetting, useMotionSetting, type MotionSetting } from '../motion';
import { Screen } from './Screen';

const choices: { value: MotionSetting; label: string; hint: string }[] = [
  { value: 'system', label: 'Match my device', hint: 'Follows the reduce motion setting on this device.' },
  { value: 'reduced', label: 'Reduce motion', hint: 'Short fades instead of movement.' },
  { value: 'full', label: 'Full motion', hint: 'All animations, even if the device asks for less.' },
];

export default function Settings() {
  const current = useMotionSetting();
  return (
    <Screen title="Settings">
      <fieldset>
        <legend>Animation</legend>
        {choices.map((choice) => (
          <div key={choice.value} style={{ minHeight: 'var(--tap)' }}>
            <input
              type="radio"
              id={`motion-${choice.value}`}
              name="motion"
              value={choice.value}
              checked={current === choice.value}
              aria-describedby={`motion-${choice.value}-hint`}
              onChange={() => setMotionSetting(choice.value)}
            />{' '}
            <label htmlFor={`motion-${choice.value}`}>{choice.label}</label>
            <p id={`motion-${choice.value}-hint`} style={{ color: 'var(--fg-muted)' }}>
              {choice.hint}
            </p>
          </div>
        ))}
      </fieldset>
      <p style={{ marginTop: 'var(--sp-5)' }}>
        <Link to={paths.engine}>How the ordering system runs in this browser</Link>
      </p>
    </Screen>
  );
}
