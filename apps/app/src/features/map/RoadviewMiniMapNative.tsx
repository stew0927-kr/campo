// MapLibre mini map for the split roadview: the viewed point, its field-of-view cone (heading_deg ± hfov/2) and the route.
// Like the route view, the map turns so the photo's heading points up (bearing = heading; north-up when unknown).
import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { OSM_ATTRIBUTION, OSM_RASTER_STYLE } from '../../map/style.ts';
import { miniMapBearing, viewCone } from '../../photos/roadviewModel.ts';
import { routeLine } from './model.ts';
import { validLngLatTuple } from './markerCoords.ts';
import type { RoadviewMiniMapProps } from './roadviewTypes.ts';
import { theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';

export function RoadviewMiniMapNative({ lngLat, headingDeg, hfovDeg, route, stops = [], label }: RoadviewMiniMapProps) {
  const camera = useRef<CameraRef>(null);
  const [loaded, setLoaded] = useState(false);
  const cone = useMemo(() => (lngLat ? viewCone(lngLat, headingDeg, hfovDeg) : null), [lngLat?.[0], lngLat?.[1], headingDeg, hfovDeg]);
  const line = useMemo(() => routeLine(route ?? []), [route]);
  const stopData = useMemo(() => ({ type: 'FeatureCollection' as const, features: stops.map((p) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [p[0], p[1]] } })) }), [stops]);
  const bearing = miniMapBearing(headingDeg);
  useEffect(() => { if (loaded && lngLat) camera.current?.easeTo({ center: lngLat, zoom: 18.5, bearing, duration: 350 }); }, [loaded, lngLat?.[0], lngLat?.[1], bearing]);
  return <View style={s.frame} accessibilityLabel={label}>
    <Map style={s.map} mapStyle={OSM_RASTER_STYLE} onDidFinishLoadingMap={() => setLoaded(true)}>
      <Camera ref={camera} initialViewState={{ center: lngLat ?? [127.045, 37.5572], zoom: 18.5, bearing }} />
      {line && <GeoJSONSource id="rv-route" data={line}>
        <Layer id="rv-route-outline" type="line" paint={{ 'line-color': t.color.surface, 'line-width': 7 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
        <Layer id="rv-route-line" type="line" paint={{ 'line-color': t.color.primary, 'line-width': 4 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
      </GeoJSONSource>}
      <GeoJSONSource id="rv-stops" data={stopData}><Layer id="rv-stop-dots" type="circle" paint={{ 'circle-radius': 4, 'circle-color': t.color.muted, 'circle-stroke-color': 'white', 'circle-stroke-width': 1.5 }} /></GeoJSONSource>
      {cone && <GeoJSONSource id="rv-cone" data={cone}>
        <Layer id="rv-cone-fill" type="fill" paint={{ 'fill-color': t.color.sage, 'fill-opacity': 0.4 }} />
        <Layer id="rv-cone-edge" type="line" paint={{ 'line-color': t.color.sage, 'line-width': 1.5 }} />
      </GeoJSONSource>}
      {lngLat && validLngLatTuple(lngLat) && <Marker id="rv-here" lngLat={lngLat} anchor="center"><View style={s.here} /></Marker>}
    </Map>
    <Text pointerEvents="none" style={s.attribution}>{OSM_ATTRIBUTION}</Text>
  </View>;
}
const s = themedStyles((t) => ({
  frame: { flex: 1, backgroundColor: t.color.mapFrame }, map: { flex: 1 },
  here: { width: 18, height: 18, borderRadius: 9, backgroundColor: t.color.primary, borderWidth: 3, borderColor: 'white', elevation: 4 },
  attribution: { position: 'absolute', top: 6, left: 6, fontSize: 10, color: t.color.text, backgroundColor: t.color.attributionBg, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4 },
}));
