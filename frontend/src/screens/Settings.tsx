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
          <label key={choice.value} style={{ display: 'block', minHeight: 'var(--tap)' }}>
            <input
              type="radio"
              name="motion"
              value={choice.value}
              checked={current === choice.value}
              onChange={() => setMotionSetting(choice.value)}
            />{' '}
            {choice.label}
            <span style={{ display: 'block', color: 'var(--fg-muted)' }}>{choice.hint}</span>
          </label>
        ))}
      </fieldset>
    </Screen>
  );
}
