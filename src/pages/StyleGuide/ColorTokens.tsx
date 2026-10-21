import { useMemo } from 'react';
import { COLOR_TOKEN_GROUPS, type ColorToken } from '../../shared/theme/tokens';
import { ClassChip } from './Specimen';

/** Reads each token's current value from the live CSS (current color mode). */
function readValues(mode: string): Record<string, string> {
  void mode; // dependency only: values change when the mode changes
  const style = getComputedStyle(document.documentElement);
  const values: Record<string, string> = {};
  for (const group of COLOR_TOKEN_GROUPS) {
    for (const token of group.tokens) {
      values[token.cssVar] = style.getPropertyValue(token.cssVar).trim();
    }
  }
  return values;
}

function TokenCard({
  token,
  value,
  utilities,
  textSample,
}: {
  token: ColorToken;
  value: string;
  utilities: string[];
  textSample: boolean;
}) {
  const missing = value === '';

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-line bg-card">
      <div
        className="flex h-14 items-center justify-center border-b border-line"
        style={textSample ? undefined : { backgroundColor: `var(${token.cssVar})` }}
      >
        {textSample && (
          <span className="text-title" style={{ color: `var(${token.cssVar})` }}>
            Aa
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <ClassChip classes={token.name} />
          {missing ? (
            <span className="badge badge-sm badge-danger">missing</span>
          ) : (
            <code className="font-mono text-caption text-ink">{value}</code>
          )}
        </div>
        <p className="text-caption text-ink-muted">{token.purpose}</p>
        <p className="font-mono text-micro font-normal text-ink-muted">
          {utilities.map((u) => `${u}-${token.name}`).join(' · ')}
        </p>
        <p className="font-mono text-micro font-normal text-ink-muted">var({token.cssVar})</p>
      </div>
    </div>
  );
}

export default function ColorTokens({ mode }: { mode: 'light' | 'dark' }) {
  const values = useMemo(() => readValues(mode), [mode]);
  const missingCount = Object.values(values).filter((v) => v === '').length;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-caption text-ink-muted">
        Values shown for <span className="badge badge-accent">{mode} mode</span>, read live from the
        CSS.{' '}
        {missingCount > 0 && (
          <span className="badge badge-danger">{missingCount} token(s) missing from theme.css</span>
        )}
      </p>
      {COLOR_TOKEN_GROUPS.map((group) => (
        <div key={group.title} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h3 className="section-label">{group.title}</h3>
            {group.modeInvariant && (
              <span className="badge badge-sm badge-neutral">same in both modes</span>
            )}
            {group.note && <p className="text-caption text-ink-muted">{group.note}</p>}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
            {group.tokens.map((token) => (
              <TokenCard
                key={token.name}
                token={token}
                value={values[token.cssVar] ?? ''}
                utilities={group.utilities}
                textSample={group.title === 'Text'}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
