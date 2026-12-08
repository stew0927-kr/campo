import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Destination } from '../../state/model.ts';
import { useAppActions, useAppSelector } from '../../state/AppState.tsx';
import { ActionCell, ActionRow, Button, Caption } from '../../ui/kit.tsx';
import { theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';

export function DestinationActions({ destination, star = false, canNavigate = true }: { destination: Destination; star?: boolean; canNavigate?: boolean }) {
  const { dispatch } = useAppActions();
  const favorite = useAppSelector((s) => s.favorites.some((item) => item.key === destination.key));
  const [favoriteChanged, setFavoriteChanged] = useState(false);
  const favoriteLabel = favorite ? '즐겨찾기 해제' : '즐겨찾기 추가';
  const toggleFavorite = () => {
    dispatch({ type: 'favorite', destination });
    setFavoriteChanged(true);
  };
  // The star variant is one row on every width (360dp phones, large text): the route button takes the rest of the row and the
  // star keeps a fixed square, so the pair never stacks. The text-button variant keeps the shared ActionRow.
  return <View>
    {star
      ? <View style={st.inlineRow}>
          <View style={st.routeCell}><Button disabled={!canNavigate} title="여기까지 길찾기" onPress={() => dispatch({ type: 'navigate', destination })} /></View>
          <Pressable accessibilityRole="button" accessibilityLabel={favoriteLabel} accessibilityState={{ selected: favorite }}
            style={({ pressed }) => [st.starButton, pressed && { backgroundColor: t.color.soft }]} onPress={toggleFavorite}>
            <Text style={st.star}>{favorite ? '★' : '☆'}</Text>
          </Pressable>
        </View>
      : <ActionRow>
          <ActionCell><Button disabled={!canNavigate} title="여기까지 길찾기" onPress={() => dispatch({ type: 'navigate', destination })} /></ActionCell>
          <ActionCell><Button secondary title={favoriteLabel} onPress={toggleFavorite} /></ActionCell>
        </ActionRow>}
    <View accessibilityLiveRegion="polite" style={(favorite || (star && favoriteChanged)) && st.status}>
      {favorite && <Caption>{star && favoriteChanged ? '내정보의 즐겨찾기에 저장했습니다.' : '내정보의 즐겨찾기에서 확인하실 수 있습니다.'}</Caption>}
      {star && favoriteChanged && !favorite && <Caption>즐겨찾기를 해제했습니다.</Caption>}
    </View>
  </View>;
}

/** Fixed width of the ☆ button next to a route button (shared with the essay tab). */
export const STAR_SIZE = 56;

const st = themedStyles((t) => ({
  inlineRow: { flexDirection: 'row', alignItems: 'stretch', gap: t.space.sm },
  routeCell: { flex: 1, minWidth: 0 },
  starButton: { width: STAR_SIZE, minHeight: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
    borderColor: t.color.border, borderRadius: t.radii.button, backgroundColor: t.color.surface },
  star: { color: t.color.primary, fontSize: 24, lineHeight: 30 },
  status: { marginTop: t.space.sm },
}));
