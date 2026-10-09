import Tooltip from '../../components/ui/Tooltip';
import { MonitorIcon, MoonIcon, SunIcon } from '../TokenSample/icons';
import { useThemeMode, type ThemeChoice } from '../TokenSample/useThemeMode';

// The color theme, in the board's header: Light, Dark, or the system's. Remembered in this browser
// (see useThemeMode); the chart's colors follow it (chart-colors.ts watches the same attribute).

const CHOICES: { value: ThemeChoice; label: string; icon: React.ReactNode }[] = [
  { value: 'light', label: 'Light', icon: <SunIcon /> },
  { value: 'dark', label: 'Dark', icon: <MoonIcon /> },
  { value: 'system', label: 'System', icon: <MonitorIcon /> },
];

export default function ThemeSwitch() {
  const { choice, setChoice } = useThemeMode();
  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className="flex rounded-full border border-line bg-field p-0.5"
    >
      {CHOICES.map((option) => {
        const on = choice === option.value;
        return (
          <Tooltip
            key={option.value}
            content={option.value === 'system' ? 'System (follows your device)' : option.label}
          >
            <button
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={option.label}
              onClick={() => setChoice(option.value)}
              className={`grid size-7 place-items-center rounded-full transition-colors [&>svg]:size-4! ${
                on ? 'bg-card text-accent-strong shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {option.icon}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
