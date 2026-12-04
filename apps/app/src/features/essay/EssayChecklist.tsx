import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge, Card, Progress, SectionHeader, s } from '../../ui/kit.tsx';
import { theme as t } from '../../ui/theme.ts';

interface Entry { id: string; label: string; time?: string }

export function EssayChecklist({ title, entries, checked, onToggle, completion, before, children }: {
  title: string;
  entries: readonly Entry[];
  checked: readonly string[];
  onToggle: (id: string) => void;
  completion: string;
  before?: ReactNode;
  children?: ReactNode;
}) {
  const total = entries.length;
  const done = entries.filter(({ id }) => checked.includes(id)).length;
  const complete = total > 0 && done === total;
  return <View style={{ gap: t.space.sm }}>
    <SectionHeader title={title} trailing={total > 0 ? <Badge label={`${done}/${total}`} tone={complete ? 'green' : 'neutral'} /> : null} />
    <Card>
      {total > 0 && <View accessible accessibilityRole="progressbar" accessibilityLabel={`${title} 진행률`} accessibilityValue={{ min: 0, max: total, now: done }}>
        <Progress value={done / total} tone="green" />
      </View>}
      {before}
      {entries.map(({ id, label, time }) => {
        const on = checked.includes(id);
        return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
          accessibilityLabel={time ? `${time} ${label}` : label} onPress={() => onToggle(id)} style={[s.check, { alignItems: 'flex-start' }]}>
          <View style={[s.box, on && s.boxOn]}><Text style={s.boxMark}>{on ? '✓' : ''}</Text></View>
          <Text style={[s.body, { flex: 1, color: t.color.text }]}>
            {time && <Text style={s.bodyStrong}>{time}{'\n'}</Text>}{label}
          </Text>
        </Pressable>;
      })}
      <View accessibilityLiveRegion="polite">
        {complete && <Text style={[s.bodyStrong, { color: t.tone.green.fg }]}>{completion}</Text>}
      </View>
      {children}
    </Card>
  </View>;
}
