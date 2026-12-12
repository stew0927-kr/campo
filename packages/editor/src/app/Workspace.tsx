// The editor screen for one loaded campus. It keeps the screen state, turns clicks and keys into Plans (model/),
// and runs every Plan through `perform` as one history entry. It never changes the map data itself.
//
// Where things live:
//   ui/registry.ts      what tools, operations and tabs exist (names, keys, tooltips)
//   app/toolClicks.ts   what a map click does in each tool          (one entry per tool)
//   operations below    whether each operation can run now, and how (one entry per operation)
//   panels below        what each side-panel tab shows              (one entry per tab)
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildingById, type EditBuilding, type EditEdge, type EditNode, type EditPlaza, type EditState, type Override, type Position, type Survey } from '@campo/core';
import { FESTIVAL_OVERLAY_ONLY, fetchSurveyFiles, saveCampus, saveSurvey } from '../api.ts';
import { MapView, type FocusRequest } from '../map/MapView.tsx';
import { brokenByLevel, brokenIds, findBroken, nextBroken, planConnectNear, type BrokenItem } from '../model/broken.ts';
import { NOT_CONNECTED_NOTICE, planAttachUnattached, planDrawnPath, unattachedNodes } from '../model/connect.ts';
import { copyBlocked, copySource, copyTargets, planCopyToFloors } from '../model/copy.ts';
import { doorPreview, planStrip, stripPreview, type StripInput } from '../model/doors.ts';
import { HandleDrag, NodeDrag, type DragResult } from '../model/drag.ts';
import { featureCenter, featureScope } from '../model/locate.ts';
import { makeObservation, type MeasureForm, type MeasureTarget } from '../model/measure.ts';
import { menuFields, planMenuEdit, selectionSummary, type MenuEdits } from '../model/menu.ts';
import { planDeletePlaza, planPlaza, planPlazaEdit, planRemovePlazaHole, plazaDraftMessage, plazaLabel, type PlazaEdits } from '../model/plaza.ts';
import {
  draftProblem, movePlazaCorner, insertPlazaCorner, planPlazaShape, redoPlazaEdit, removePlazaCorner, startPlazaEdit, undoPlazaEdit, type PlazaEditDraft,
} from '../model/plazaEdit.ts';
import { edgePickLabel, planMergePlazas, type PlazaEdgePick } from '../model/plazaMerge.ts';
import { buildingAt } from '../model/building.ts';
import { planEdgeWidth, widthTargets } from '../model/edgeWidth.ts';
import { breaklinePositions, insertBreaklinePoint, moveBreaklinePoint, planElevationFlag, removeBreaklinePoint, sideLabel } from '../model/elevation.ts';
import { fetchOsmBuilding, osmCode, planOsmBuilding } from '../model/osm.ts';
import { embeddedOsmBuilding } from '../model/osmCampusData.ts';
import { buildingsToDelete, planDelete, planFlip, planMerge, planSetProps, propsPatch, type CommonEdits } from '../model/ops.ts';
import { isError, planReason, runPlan, type PlanResult } from '../model/plan.ts';
import { OUTDOOR, defaultLevel, edgeInScope, levelStep, nodeInScope, nodeStrong, sameScope, scopeLabel, type Scope } from '../model/scope.ts';
import { propsOf, type Session } from '../model/session.ts';
import { edgeMidpoint, planSplit } from '../model/split.ts';
import { planUnsync, syncedIn, withSyncMirror } from '../model/sync.ts';
import { loadSurveys, planSurveyImport, readSurveyFile, surveyNotes, withSurvey } from '../model/survey.ts';
import type { PathVertex } from '../model/tools.ts';
import { levelRemoveBlocked, planRenameBuilding, planSetBuildingLevels, planSetBuildingName, planSetFloorHeight, planSetPlinthFloors, renameBlocked } from '../model/buildingEdit.ts';
import { BreaklineForm, BreaklinePanel, breaklineTitle } from '../ui/BreaklineForm.tsx';
import { BuildingPanel } from '../ui/BuildingPanel.tsx';
import { ChecksPanel } from '../ui/ChecksPanel.tsx';
import { BreaklineContextMenu, BuildingContextMenu, ContextMenu, PlazaContextMenu } from '../ui/ContextMenu.tsx';
import { PlazaPanel } from '../ui/PlazaPanel.tsx';
import { CopyPanel } from '../ui/CopyPanel.tsx';
import { CrossPicker } from '../ui/CrossPicker.tsx';
import { FloorPicker } from '../ui/FloorPicker.tsx';
import { HistoryButtons } from '../ui/HistoryButtons.tsx';
import { OutlineForm } from '../ui/OutlineForm.tsx';
import { PlazaEditForm, PlazaMergeForm } from '../ui/PlazaForms.tsx';
import { View3DButton } from '../ui/View3DButton.tsx';
import { TerrainButton } from '../ui/TerrainButton.tsx';
import { PhotoButton, PhotoPanel } from '../ui/PhotoPanel.tsx';
import { DeletePhotoDialog } from '../ui/Dialogs.tsx';
import { usePhotos } from '../photos/usePhotos.ts';
import type { PhotoRow } from '../photos/photoModel.ts';
import { measuredFloorLevels, plinthFloors } from '@campo/core';
import { deckLayers } from '../map/deck3d.ts';
import { fetchTerrain } from '../api.ts';
import { LOCAL_SAVE_NOTICE, PC_ONLY, SERVER_MODE, SERVER_SAVED_TAIL, saveTargetNotice } from '../storage.ts';
import { sampleTerrainGrid, terrainBase, terrainTop, type TerrainGrid, type TerrainWall } from '../model/terrain3d.ts';
import { fineGround, type TerrainTile } from '../model/terrainFootprint.ts';
import type { RoadSegmentJson } from '../model/roadRibbon.ts';
import { ExaggerationControl } from '../ui/ExaggerationControl.tsx';
import { DhEdgesDialog } from '../ui/DhEdgesDialog.tsx';
import { HelpDialog } from '../ui/HelpDialog.tsx';
import { MeasurePanel } from '../ui/MeasurePanel.tsx';
import { PropertiesPanel } from '../ui/PropertiesPanel.tsx';
import { OPERATIONS, TOOLS, parseKey, toolAvailable, toolDef, toolLabel, type OperationId, type PanelTab, type Tool } from '../ui/registry.ts';
import { ReportsPanel } from '../ui/ReportsPanel.tsx';
import { RoutePanel } from '../ui/RoutePanel.tsx';
import { SidePanel } from '../ui/SidePanel.tsx';
import { StatusBar } from '../ui/StatusBar.tsx';
import { StripForm } from '../ui/StripForm.tsx';
import { SurveyNotes } from '../ui/SurveyNotes.tsx';
import { Toolbar, type OperationState } from '../ui/Toolbar.tsx';
import { TOOL_OPTIONS } from '../ui/ToolOptions.tsx';
import { effectiveAddKind, followBuildingRename, initialStrip, initialUi, reconcileUi, stripStage, type StripState, type UiState } from '../ui/ui-state.ts';
import { AppDialogs, type Dialog } from './AppDialogs.tsx';
import { commitSave, prepareSave } from './persist.ts';
import { toolClicks } from './toolClicks.ts';
import { useElevation } from './useElevation.ts';
import { useFestival } from './useFestival.ts';
import { FestivalPanel } from '../ui/FestivalPanel.tsx';
import { FestivalPhoto, type AnchorDraft } from '../ui/FestivalPhoto.tsx';
import type { FestivalView } from '../map/MapView.tsx';
import { useInspection } from './useInspection.ts';
import { useReports } from './useReports.ts';
import { useShortcuts, type KeyBinding } from './useShortcuts.ts';
import {
  insertDraftCorner, moveDraftCorner, planOutline, planResetOutline, redoDraft, removeDraftCorner, startOutline, undoDraft, type OutlineDraft,
} from '../model/outlineEdit.ts';
import type { BreaklineEditView, BreaklineHit, OutlineEditView, PlazaEditView, PlazaMergeView, PlazaSideHit } from '../map/MapView.tsx';
import type { BreakLineSide } from '@campo/core/elevation';

type Notice = { text: string; tone: 'info' | 'warn' | 'error' } | null;

const DRAG_DONE: Record<Extract<DragResult, { ok: true }>['kind'], string> = {
  move: '지점을 옮겼습니다.',
  merge: '지점을 합쳤습니다.',
  split: '구간 위에 지점을 이었습니다.',
  handle: '구간 가운데에 새 지점을 만들었습니다.',
};

/** Lowest and highest height of a grid (metres), for the 지형 3D legend. */
function terrainRange(grid: TerrainGrid): [number, number] {
  const base = terrainBase(grid);
  let top = base;
  for (const h of grid.z) if (h !== null && h > top) top = h;
  return [base, top];
}

const stripInput = (s: StripState): StripInput | null => (s.first && s.last ? {
  corridorEdgeIds: s.edgeIds, first: s.first, last: s.last, count: Math.floor(Number(s.count)), startRef: s.startRef, refStep: s.refStep, doorsPerRoom: s.doorsPerRoom,
} : null);

/**
 * `session` is the edit engine (history, id generator, what the engine left out on load). It is mutable; `state` mirrors its current state.
 * `overlayOnly` (축제 지도 hanyang-seoul-festival): the map shown is the base map (hanyang-seoul) plus the festival overlay;
 * a save writes festival-overlay.json only, and is refused while the map itself has unsaved edits.
 */
export function Workspace({ session, overlayOnly = false }: { session: Session; overlayOnly?: boolean }) {
  const { history, ctx } = session;
  const [state, setState] = useState<EditState>(() => history.current());
  /** The state as last loaded or saved, to tell whether there are unsaved changes. */
  const [savedState, setSavedState] = useState<EditState>(state);
  const [ui, setUi] = useState<UiState>(initialUi);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [strip, setStrip] = useState<StripState>(initialStrip);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [notice, setNotice] = useState<Notice>(() => (session.passthrough.length > 0
    ? { text: `스키마에 맞지 않거나 이어진 지점이 없는 Feature ${session.passthrough.length}개는 고치지 않고 그대로 저장합니다.`, tone: 'error' }
    : null));
  const [saving, setSaving] = useState(false);
  /** Right-click menu (page coordinates), the 다른 층에 복사 window (the ids it was opened for, and its result), the shortcut list. */
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  /** 고도 단절선: the drawn line selected for editing (not part of ui.selection: it lives in the elevation store), and its right-click menu. */
  const [lineSel, setLineSel] = useState<string | null>(null);
  const [lineMenu, setLineMenu] = useState<(BreaklineHit & { x: number; y: number }) | null>(null);
  const [copyPanel, setCopyPanel] = useState<{ ids: string[]; result: string[] | null } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dhOpen, setDhOpen] = useState(false);
  /** 외곽선 수정: the outline being edited (one history entry on 완료). */
  const [outline, setOutline] = useState<OutlineDraft | null>(null);
  /** 평지 모양 수정: the plaza rings being edited (one history entry on 완료). */
  const [plazaDraft, setPlazaDraft] = useState<PlazaEditDraft | null>(null);
  /** 평지 합치기: the first side picked (null: still waiting for it); the mode ends when the merge runs or is cancelled. */
  const [plazaMerge, setPlazaMerge] = useState<{ first: PlazaEdgePick | null } | null>(null);
  /** 3D 보기: the map tilted with every building's floors stacked by height. */
  const [view3d, setView3d] = useState(false);
  /** 지형 3D: on or off (independent of 건물 3D), and the grid once it has been asked for (null: none; undefined: not yet). */
  const [terrain3d, setTerrain3d] = useState(false);
  const [terrainGrid, setTerrainGrid] = useState<TerrainGrid | null | undefined>(undefined);
  /** 옹벽: the 1 m sections across the drawn walls that came with the grid (none with the sample relief). */
  const [terrainWalls, setTerrainWalls] = useState<TerrainWall[]>([]);
  /** 평지: the height the solver held each plaza at (/terrain plazaHeights; none before a recompute). */
  const [plazaHeights, setPlazaHeights] = useState<Record<string, number>>({});
  /** 평지: the grid again at 1 m round each plaza (/terrain tiles; none with the sample relief or before a recompute). */
  const [terrainTiles, setTerrainTiles] = useState<TerrainTile[]>([]);
  /** 길: the corridors the solver fixed (/terrain roads), drawn as ribbons in 지형 3D (none with the sample relief or before a recompute). */
  const [terrainRoads, setTerrainRoads] = useState<RoadSegmentJson[]>([]);
  /** The grid has been asked for (refs: the reload runs from callbacks made in earlier renders), and the latest request. */
  const terrainAsked = useRef(false);
  const terrainSeq = useRef(0);
  /** 높이 과장 of both 3D views: kept while they are turned off and on again, back to 1 only when the page is reloaded (never saved). */
  const [exaggeration, setExaggeration] = useState(1);
  const toggleTerrain = () => {
    if (terrain3d) {
      setTerrain3d(false);
      return info(view3d ? '지형 3D를 껐습니다. 건물 3D는 그대로입니다.' : '지형 3D를 껐습니다.');
    }
    setTerrain3d(true);
    if (terrainAsked.current) return;
    terrainAsked.current = true;
    const seq = ++terrainSeq.current;
    fetchTerrain(session.campusId).then(
      ({ grid, walls, plazaHeights: heights, tiles, roads }) => {
        if (seq !== terrainSeq.current) return;
        setTerrainGrid(grid ?? sampleTerrainGrid(session.meta.center));
        setTerrainWalls(grid ? walls : []);
        setPlazaHeights(grid ? heights : {});
        setTerrainTiles(grid ? tiles : []);
        setTerrainRoads(grid ? roads : []);
        info(grid
          ? `${grid.source === 'corrected' ? '보정한 고도 그리드' : 'DEM(보정 전)'}로 지형을 그렸습니다. 바깥 길과 건물 1층 외곽선이 지형 높이에 올라갑니다.${walls.length > 0 ? ` 옹벽 ${walls.length}개는 1 m 단면으로 그립니다.` : ''}`
          : '보정 고도 그리드도 DEM도 없어 샘플 지형(실제 고도가 아님)을 보여 줍니다. derived/<캠퍼스>/에 DEM을 두고 고도 다시 계산을 돌리면 실제 지형이 나옵니다.');
      },
      // Without the dev server's elevation API: the sample, so the view can still be tried.
      () => {
        if (seq !== terrainSeq.current) return;
        setTerrainGrid(sampleTerrainGrid(session.meta.center));
        setTerrainWalls([]);
        setTerrainTiles([]);
        setTerrainRoads([]);
        info(SERVER_MODE
          ? `실제 고도 지형은 PC 편집기에서만 됩니다. 샘플 지형(실제 고도가 아님)을 보여 줍니다.`
          : '고도 그리드를 불러오지 못해 샘플 지형(실제 고도가 아님)을 보여 줍니다.');
      },
    );
  };
  /**
   * After 고도 다시 계산 wrote new files, or a break line was saved: the grid and the walls are read again (if they were ever
   * asked for), so 지형 3D shows the corrected relief and the walls follow the lines. Only the latest request is applied.
   */
  const reloadTerrain = () => {
    if (!terrainAsked.current) return;
    const seq = ++terrainSeq.current;
    fetchTerrain(session.campusId).then(
      ({ grid, walls, plazaHeights: heights, tiles, roads }) => {
        if (seq !== terrainSeq.current || !grid) return;
        setTerrainGrid(grid);
        setTerrainWalls(walls);
        setPlazaHeights(heights);
        setTerrainTiles(tiles);
        setTerrainRoads(roads);
      },
      () => {
        if (seq === terrainSeq.current) info('다시 계산한 지형을 불러오지 못했습니다. 지형 3D를 껐다 켜 보세요.');
      },
    );
  };
  /** Bumped when the session's unsaved measurements or loaded observations change (they live in the session, outside the edit history). */
  const [obsRev, setObsRev] = useState(0);
  /** Field surveys imported so far (data/surveys): their photos and readings are shown under 상세 정보. */
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const surveyInput = useRef<HTMLInputElement>(null);
  /** Key of the last property edit, so a slider drag becomes one history entry. */
  const lastProp = useRef<string | null>(null);

  const info = (text: string) => setNotice({ text, tone: 'info' });
  const fail = (text: string) => setNotice({ text, tone: 'error' });
  // ---- 축제 오버레이(토글): 지도 데이터와 분리된 표시 전용 파일. 기본은 꺼짐 ----
  // 축제 부스 마그넷·사진 배치가 쓰는 건물 외곽선(이름과 함께).
  const festivalBuildings = useMemo(() => Object.values(state.buildings).map((b) => ({ id: b.id, name: b.props.name, ring: (b.polygon[0] ?? []) as Position[] })).filter((b) => b.ring.length >= 3), [state.buildings]);
  const festivalWalls = useMemo(() => festivalBuildings.map((b) => b.ring), [festivalBuildings]);
  const festival = useFestival(session, { info, fail, confirm: (q) => window.confirm(q) }, festivalWalls);
  /** 사진으로 초안 만들기 창, 그 기준점들, 지도에서 자리를 누르기를 기다리는 기준점. */
  const [festivalPhoto, setFestivalPhoto] = useState(false);
  const [festivalAnchors, setFestivalAnchors] = useState<AnchorDraft[]>([]);
  /** 축제 패널이 지도에서 한 점을 받는 중(장소 자리·부스 배치 자리). */
  const [festivalPick, setFestivalPick] = useState<{ purpose: string; onPick: (at: Position) => void } | null>(null);
  const [anchorPick, setAnchorPick] = useState<number | null>(null);
  /** 지도에서 새 부스(사각형 두 모서리)·새 게이트 자리를 찍는 중. */
  const [boothDraw, setBoothDraw] = useState(false);
  const [gatePick, setGatePick] = useState(false);
  /** 사진 토글(관리자 웹 /map/ 서버 빌드): 지금 범위의 사진 지점 핀, 핀을 누르면 그 지점 사진 교체·삭제. */
  const photos = usePhotos(session.campusId, state.nodes, ui.scope);
  const [photoDelete, setPhotoDelete] = useState<PhotoRow | null>(null);
  const photoPin = photos.open ? photos.pins.pins.find((p) => p.nodeId === photos.open) ?? null : null;
  const patchUi = (patch: Partial<UiState> | ((ui: UiState) => Partial<UiState>)) => setUi((u) => ({ ...u, ...(typeof patch === 'function' ? patch(u) : patch) }));
  const sync = () => setState(history.current());

  const dataDirty = useMemo(() => state !== savedState && JSON.stringify(state) !== JSON.stringify(savedState), [state, savedState]);
  /** 지도 데이터 또는 축제 오버레이에 저장하지 않은 변경이 있는가(Ctrl+S가 쓴다). */
  const dirty = dataDirty || festival.dirty;
  const pendingMeasures = session.pendingObservations.length;
  useEffect(() => {
    if (!dirty && pendingMeasures === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, pendingMeasures]);

  // Whatever the screen points at can disappear (delete, merge, undo): selection, shown floor, picks. See reconcileUi.
  useEffect(() => {
    setUi((u) => reconcileUi(u, state));
  }, [state]);

  const { checks, graph, places, routeResults, routeShown, nearest, routeLines, routeFocus, routeNotices, measureTarget, measure } = useInspection(session, state, ui, obsRev);

  // ---- Edits: every one is a Plan of core actions run as one history entry ----

  /** Run a plan. Returns the error (for a dialog to show) or undefined. `coalesce` folds repeated edits of one thing into one entry. */
  const perform = (result: PlanResult, coalesce?: string): string | undefined => {
    if (isError(result)) {
      fail(result.error);
      return result.error;
    }
    if (coalesce !== undefined && lastProp.current === coalesce && history.canUndo()) history.undo();
    const r = runPlan(history, result);
    lastProp.current = r.ok ? coalesce ?? null : null;
    sync();
    if (!r.ok) {
      fail(r.reason);
      return r.reason;
    }
    setDialog(null);
    const notices = result.notices ?? [];
    setNotice({
      text: [`${result.annotation}: 완료했습니다.`, ...r.warnings, ...notices].join(' '),
      tone: r.warnings.length > 0 || notices.includes(NOT_CONNECTED_NOTICE) ? 'warn' : 'info',
    });
    return undefined;
  };

  // ---- 고도: dirty marks, 고도 다시 계산, 불연속선, the slope parts of the routes (useElevation.ts) ----
  const elevation = useElevation({ session, state, perform, info, fail, routes: routeResults, shown: routeShown, nearest: nearest?.result ?? null, onSolved: reloadTerrain, onStoreSaved: reloadTerrain });

  // ---- 고도 단절선 selected for editing: its side, drop and points go to the elevation store (not the edit history) ----
  const selectedLine = lineSel ? elevation.breaklines.find((b) => b.id === lineSel) : undefined;
  const selectLine = (id: string | null) => {
    setLineSel(id);
    setLineMenu(null);
    if (id === null) return;
    patchUi({ selection: [], pickFrom: null, panelTab: 'properties' });
    const line = elevation.breaklines.find((b) => b.id === id);
    info(line?.lowSide
      ? `${breaklineTitle(elevation.breaklines, id)}을(를) 골랐습니다. 낮은 쪽은 ${sideLabel(line.lowSide)}입니다. 점을 끌어 옮기거나 선분을 눌러 점을 더합니다.`
      : `${breaklineTitle(elevation.breaklines, id)}을(를) 골랐습니다. 선 옆을 가리키면 흐린 톱니가 보이고, 낮은 쪽 면을 누르면 정해집니다.`);
  };
  // The line is gone (removed, another campus): nothing selected. A feature selected on the map lets the line go.
  useEffect(() => {
    if (lineSel && !selectedLine) setLineSel(null);
  }, [lineSel, selectedLine]);
  useEffect(() => {
    if (ui.selection.length > 0) setLineSel(null);
  }, [ui.selection]);
  const setLineSide = (id: string, side: BreakLineSide | null) =>
    elevation.updateBreakline(id, { lowSide: side }, side ? `낮은 쪽 면을 ${sideLabel(side)}으로 정했습니다.` : '낮은 쪽 면을 지웠습니다.');
  const setLineDrop = (id: string, dropM: number | null) =>
    elevation.updateBreakline(id, { dropM }, dropM === null ? '높이차를 지웠습니다.' : `높이차를 ${dropM} m로 넣었습니다.`);
  const linePoints = (id: string) => {
    const line = elevation.breaklines.find((b) => b.id === id);
    return line ? breaklinePositions(line) : null;
  };
  const deleteLine = (id: string) => {
    elevation.removeBreakline(id);
    setLineSel(null);
    setLineMenu(null);
  };
  const breaklineEdit = useMemo<BreaklineEditView>(() => ({
    selected: lineSel,
    onSelect: selectLine,
    onSide: (id, side) => {
      const line = elevation.breaklines.find((b) => b.id === id);
      if (line?.lowSide !== side) setLineSide(id, side);
    },
    onMovePoint: (id, index, to) => {
      const pts = linePoints(id);
      if (pts) elevation.updateBreakline(id, { coordinates: moveBreaklinePoint(pts, index, to) }, '꺾은점을 옮겼습니다.');
    },
    onInsertPoint: (id, segment, at) => {
      const pts = linePoints(id);
      if (pts) elevation.updateBreakline(id, { coordinates: insertBreaklinePoint(pts, segment, at) }, '꺾은점을 더했습니다.');
    },
  }), [lineSel, elevation.breaklines]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawnLine = (coords: Position[]) => {
    void elevation.addBreakline(coords).then((id) => {
      if (id) {
        setLineSel(id);
        patchUi({ selection: [], panelTab: 'properties' });
      }
    });
  };

  const stepHistory = (dir: 'undo' | 'redo') => {
    if (outline) {
      setOutline((d) => d && (dir === 'undo' ? undoDraft(d) : redoDraft(d)));
      return;
    }
    if (plazaDraft) {
      setPlazaDraft((d) => d && (dir === 'undo' ? undoPlazaEdit(d) : redoPlazaEdit(d)));
      return;
    }
    history[dir]();
    lastProp.current = null;
    sync();
    info(dir === 'undo' ? '되돌렸습니다.' : '다시 했습니다.');
  };

  // ---- What is shown: the tool, the floor, the place ----

  /**
   * The building 건물 외곽선 가져오기 just added stays selected (yellow outline) only until the next tool or tab:
   * switching away puts it back to the plain outline.
   */
  const imported = useRef<string | null>(null);
  const dropImported = (): Partial<UiState> => {
    const id = imported.current;
    imported.current = null;
    return id !== null && ui.selection.includes(id) ? { selection: ui.selection.filter((x) => x !== id) } : {};
  };
  /** Another tool: nothing stays selected (highlighted) from the one before, and the right-click menus close. */
  const setTool = (tool: Tool) => {
    if (tool === 'outline') return beginOutline();
    // 평지 모양 수정 / 합치기 end when another tool is chosen.
    if (plazaDraft) setPlazaDraft(null);
    if (plazaMerge) setPlazaMerge(null);
    patchUi((u) => ({ tool, pickFrom: null, ...(tool !== u.tool ? { selection: [] } : dropImported()) }));
    if (tool !== ui.tool) {
      imported.current = null;
      setLineSel(null);
      setCtxMenu(null);
      setLineMenu(null);
    }
    setStrip(initialStrip);
    setNotice(null);
  };

  // ---- 외곽선 수정: the floor shown (or, outdoors, the building picked) is edited in a draft; 완료 is one history entry ----

  /** Start on a building and floor (null: the building outline); without a target, on the floor shown or the building selected. */
  const beginOutline = (target?: { buildingId: string; level: number | null }) => {
    const picked = ui.selection.length === 1 ? buildingById(state, ui.selection[0]!) : undefined;
    const at = target
      ?? (ui.scope.kind === 'building' ? { buildingId: ui.scope.buildingId, level: ui.scope.level }
        : picked ? { buildingId: picked.id, level: null }
        : ui.selectedBuildingId ? { buildingId: ui.selectedBuildingId, level: null } : null);
    if (!at) return info(`외곽선을 고칠 건물을 먼저 골라 주세요. [${toolLabel('select-building')}]으로 건물과 층을 고르면 그 층의 외곽선을 고칩니다.`);
    const draft = startOutline(state, at.buildingId, at.level);
    if ('error' in draft) return fail(draft.error);
    setOutline(draft);
    // The building was read from the selection above; now nothing stays selected while the outline is edited.
    imported.current = null;
    setLineSel(null);
    setCtxMenu(null);
    setLineMenu(null);
    patchUi({ tool: 'outline', pickFrom: null, selection: [], ...(at.level !== null ? { scope: { kind: 'building', buildingId: at.buildingId, level: at.level }, selectedBuildingId: at.buildingId } : {}) });
    setStrip(initialStrip);
    setNotice(null);
  };
  // Another floor picked while editing: that floor's outline (what was not finished is dropped). Another tool: the draft goes.
  useEffect(() => {
    if (ui.tool !== 'outline') {
      setOutline(null);
      return;
    }
    if (ui.scope.kind !== 'building') return;
    const { buildingId, level } = ui.scope;
    setOutline((d) => {
      if (d && d.buildingId === buildingId && d.level === level) return d;
      const next = startOutline(state, buildingId, level);
      return 'error' in next ? d : next;
    });
  }, [ui.tool, ui.scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const endOutline = () => patchUi({ tool: 'select', pickFrom: null });
  const finishOutline = () => {
    if (!outline) return;
    if (outline.past.length === 0) {
      endOutline();
      return info('바뀐 것이 없어 외곽선 수정을 마쳤습니다.');
    }
    if (perform(planOutline(outline)) === undefined) endOutline();
  };
  const cancelOutline = () => {
    endOutline();
    info('외곽선 수정을 취소했습니다. 고친 것은 반영하지 않았습니다.');
  };
  const resetOutline = () => {
    if (!outline || outline.level === null) return;
    if (perform(planResetOutline(state, outline.buildingId, outline.level)) !== undefined) return;
    const next = startOutline(history.current(), outline.buildingId, outline.level);
    if (!('error' in next)) setOutline(next);
  };
  const outlineView = useMemo<OutlineEditView | null>(() => (outline ? {
    corners: outline.corners,
    holes: outline.holes,
    onMove: (index, to) => setOutline((d) => d && moveDraftCorner(d, index, to)),
    onInsert: (side, at) => setOutline((d) => d && insertDraftCorner(d, side, at)),
    onRemove: (index) => {
      const next = removeDraftCorner(outline, index);
      if ('error' in next) fail(next.error);
      else setOutline(next);
    },
  } : null), [outline]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 평지 모양 수정: 꼭짓점을 지도에서 고치는 draft; 완료가 한 번의 history 항목 ----

  /** Start on a plaza (the selected one); its outer ring and its holes are edited on the map. */
  const beginPlazaEdit = (plazaId: string) => {
    const draft = startPlazaEdit(state, plazaId);
    if ('error' in draft) return fail(draft.error);
    setPlazaMerge(null);
    setPlazaDraft(draft);
    setOutline(null);
    setLineSel(null);
    setCtxMenu(null);
    setLineMenu(null);
    patchUi({ tool: 'select', pickFrom: null, selection: [], scope: { kind: 'outdoor' } });
    setStrip(initialStrip);
    setNotice({ text: `${plazaLabel(state.plazas[plazaId]!)} 모양을 고칩니다. 꼭짓점을 끌어 옮기고, 선 위 우클릭으로 더하고, 꼭짓점 우클릭으로 지웁니다.`, tone: 'info' });
  };
  const finishPlazaEdit = () => {
    if (!plazaDraft) return;
    if (plazaDraft.past.length === 0) {
      setPlazaDraft(null);
      return info('바뀐 것이 없어 모양 수정을 마쳤습니다.');
    }
    const problem = draftProblem(plazaDraft);
    if (problem) return fail(problem);
    if (perform(planPlazaShape(state, plazaDraft)) === undefined) {
      setPlazaDraft(null);
      info('평지 모양을 반영했습니다. 되돌리기 한 번으로 취소할 수 있습니다.');
    }
  };
  const cancelPlazaEdit = () => {
    setPlazaDraft(null);
    info('평지 모양 수정을 취소했습니다. 고친 것은 반영하지 않았습니다.');
  };
  const plazaEditView = useMemo<PlazaEditView | null>(() => (plazaDraft ? {
    plazaId: plazaDraft.plazaId,
    rings: plazaDraft.rings,
    onMove: (ring, index, to) => setPlazaDraft((d) => d && movePlazaCorner(d, ring, index, to)),
    onInsert: (ring, side, at) => setPlazaDraft((d) => d && insertPlazaCorner(d, ring, side, at)),
    onRemove: (ring, index) => {
      const next = removePlazaCorner(plazaDraft, ring, index);
      if ('error' in next) fail(next.error);
      else setPlazaDraft(next);
    },
  } : null), [plazaDraft]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 평지 합치기: 두 평지에서 한 변씩 눌러 그 사이를 채워 하나로 합친다 ----

  const beginPlazaMerge = () => {
    setPlazaDraft(null);
    setOutline(null);
    setLineSel(null);
    setCtxMenu(null);
    setLineMenu(null);
    setPlazaMerge({ first: null });
    patchUi({ tool: 'select', pickFrom: null, selection: [], scope: { kind: 'outdoor' } });
    setStrip(initialStrip);
    setNotice({ text: '평지 합치기: 합칠 두 평지에서 한 변씩 눌러 주세요. 두 변 사이의 공간까지 채워 하나의 평지가 됩니다.', tone: 'info' });
  };
  const cancelPlazaMerge = () => {
    setPlazaMerge(null);
    info('평지 합치기를 그만두었습니다.');
  };
  /** A side was clicked: the first is remembered, the second merges the two plazas into the first one. */
  const onMergeSide = (hit: PlazaSideHit | null) => {
    if (!hit) return info('평지의 변을 눌러 주세요. 합칠 평지 테두리 가까이를 누르면 됩니다.');
    const pick: PlazaEdgePick = { plazaId: hit.plazaId, ring: hit.ring, segment: hit.segment, at: hit.at };
    const first = plazaMerge?.first ?? null;
    if (!first) {
      setPlazaMerge({ first: pick });
      return info(`${edgePickLabel(state, pick)}을(를) 골랐습니다. 합칠 다른 평지의 변을 눌러 주세요.`);
    }
    if (first.plazaId === pick.plazaId) {
      setPlazaMerge({ first: null });
      return info('같은 평지의 변을 다시 눌러 골랐던 것을 취소했습니다. 다른 평지의 변을 눌러 주세요.');
    }
    if (perform(planMergePlazas(state, first, pick)) !== undefined) return;
    setPlazaMerge(null);
    patchUi({ selection: [first.plazaId], panelTab: 'properties' });
    info('두 평지를 하나로 합쳤습니다. 되돌리기 한 번으로 취소할 수 있습니다.');
  };
  const plazaMergeView = useMemo<PlazaMergeView | null>(() => (plazaMerge ? {
    picks: plazaMerge.first ? [plazaMerge.first] : [],
    onClick: (hit) => onMergeSide(hit),
  } : null), [plazaMerge, state]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Jump to `scope` (from a list, not the floor picker). A tool that cannot be used there gives way to 선택. */
  const showScope = (scope: Scope, patch: Partial<UiState>) => setUi((u) => ({
    ...u,
    scope,
    selectedBuildingId: scope.kind === 'building' ? scope.buildingId : null,
    pickFrom: null,
    tool: toolAvailable(u.tool, scope) ? u.tool : 'select',
    ...patch,
  }));
  const focusOn = (position: Position) => setFocus((prev) => ({ position, seq: (prev?.seq ?? 0) + 1 }));

  /** The floor picker and [ ]. Picking a floor is usually followed by adding points; tools that span floors keep their first pick. */
  const showFloor = (scope: Scope, keepPick = false) => setUi((u) => ({
    ...u,
    scope,
    selectedBuildingId: scope.kind === 'building' ? scope.buildingId : null,
    tool: u.tool === 'select-building' || !toolAvailable(u.tool, scope) ? (scope.kind === 'building' ? 'add-node' : 'select') : u.tool,
    pickFrom: keepPick ? u.pickFrom : null,
  }));

  /** Placing something on another floor shows that floor from then on; the outdoors never takes the view away from a floor. */
  const followScope = (scope: Scope) => {
    if (scope.kind === 'building' && !sameScope(scope, ui.scope)) patchUi({ scope, selectedBuildingId: scope.buildingId });
  };

  /** [ and ]: the floor below / above the one shown. */
  const stepFloor = (dir: -1 | 1) => {
    const buildingId = ui.scope.kind === 'building' ? ui.scope.buildingId : ui.selectedBuildingId;
    const b = buildingId ? buildingById(state, buildingId) : undefined;
    if (!b) return info(`${toolLabel('select-building')}으로 건물을 고르면 [ ] 로 층을 옮길 수 있습니다.`);
    const next = ui.scope.kind === 'building' ? levelStep(b, ui.scope.level, dir) : defaultLevel(b);
    if (next === null) return info(dir < 0 ? '더 내려갈 층이 없습니다.' : '더 올라갈 층이 없습니다.');
    showFloor({ kind: 'building', buildingId: b.id, level: next });
  };

  /** Show and select a Feature (검사 목록, 제보). `from`: the state to look it up in, when newer than the rendered one. */
  const locateFeature = (featureId: string, from: EditState = state) => {
    const scope = featureScope(from, featureId);
    showScope(scope, {
      selection: [featureId],
      // A building is outdoors, but its floor picker opens.
      ...(scope.kind === 'outdoor' && buildingById(from, featureId) ? { selectedBuildingId: featureId } : {}),
    });
    const center = featureCenter(from, featureId);
    if (center) focusOn(center);
  };
  const showPlace = (scope: Scope, position: Position) => {
    showScope(scope, { selection: [] });
    focusOn(position);
  };

  // ---- Map clicks: one handler per tool (toolClicks.ts). 길 그리기 and 건물 외곽선 그리기 draw with Terra Draw instead. ----
  /** OSM 건물 가져오기: the outline under the click comes from OpenStreetMap; the building it becomes is one history entry. */
  const importOsm = async (position: Position) => {
    // The embedded campus files answer at once; only a click outside every file asks the Overpass servers.
    // (A click on a campo building goes to fetchOsmBuilding too: it refuses that without any network.)
    const here = buildingAt(history.current(), position);
    const local = here ? null : await embeddedOsmBuilding(position);
    if (!local || 'outside' in local) info('OpenStreetMap에서 건물 외곽선을 찾는 중입니다…');
    const found = local && !('outside' in local) ? local : await fetchOsmBuilding(history.current(), position);
    if ('error' in found) return fail(found.error);
    if (perform(planOsmBuilding(history.current(), found.building)) !== undefined) return;
    const id = `bldg_${osmCode(found.building.osmId)}`;
    patchUi({ selection: [id], selectedBuildingId: id, panelTab: 'properties' });
    imported.current = id;
  };
  const onToolClick = toolClicks({
    state, ctx, ui, strip, perform, patchUi, setStrip, followScope, showFloor, info, fail,
    importOsm: (position) => void importOsm(position),
    currentState: () => history.current(),
    openDialog: setDialog,
    clearNotice: () => setNotice(null),
  });
  const runStrip = () => {
    const input = stripInput(strip);
    if (!input) return fail('첫 문과 마지막 문 자리를 먼저 눌러 주세요.');
    if (perform(planStrip(state, ctx, input)) === undefined) setStrip(initialStrip);
  };

  const onPathDrawn = useCallback((vertices: PathVertex[], scope: Scope) => {
    const drawn = planDrawnPath(state, ctx, vertices, ui.outdoorKind, scope, ui.pathShape);
    if (!drawn) return setNotice(null);
    const plan = withSyncMirror(state, ctx, drawn);
    if (perform(plan) === undefined) followScope(scope);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, state, ui.outdoorKind, ui.pathShape, ui.scope]);

  const onBoxSelect = (ids: string[]) => {
    patchUi({ selection: ids, ...(ids.length > 0 ? { panelTab: 'properties' as const } : {}) });
    info(ids.length > 0 ? `${selectionSummary(state, ids)}를 골랐습니다.` : '상자 안에 고를 수 있는 지점이나 건물이 없습니다.');
  };

  // ---- Dragging (the drag classes own the history side, SPEC-v0.2 5.1) ----
  const beginDrag = (nodeId: string) => new NodeDrag(history, ctx, nodeId);
  const beginHandleDrag = (edgeId: string): HandleDrag | string => {
    const mid = edgeMidpoint(state, edgeId);
    return mid ? HandleDrag.create(history, ctx, edgeId, mid) : '구간을 찾을 수 없습니다.';
  };
  const onDragEnd = (result: DragResult | null) => {
    lastProp.current = null;
    sync();
    if (result === null) return info('끌기를 취소했습니다. 지점을 원래 자리로 되돌렸습니다.');
    if (!result.ok) return fail(`${result.reason} 지점을 원래 자리로 되돌렸습니다.`);
    setNotice({ text: [DRAG_DONE[result.kind], ...result.warnings].join(' '), tone: result.warnings.length > 0 ? 'warn' : 'info' });
  };

  // ---- Operations (SPEC-v0.2 5.3): the plan each would run on the selection, and why it cannot run now ----
  const selectionOps = useMemo(() => {
    const plans = {
      delete: planDelete(state, ctx, ui.selection, false),
      merge: planMerge(state, ctx, ui.selection),
      flip: planFlip(state, ui.selection),
      split: planSplit(state, ctx, ui.selection),
    };
    const reason = (plan: PlanResult) => (isError(plan) ? plan.error : planReason(state, plan));
    return {
      plans,
      blocked: { delete: reason(plans.delete), merge: reason(plans.merge), flip: reason(plans.flip), split: reason(plans.split) },
    };
  }, [ctx, state, ui.selection]);
  /** Points of the floor being shown that are not joined to a corridor yet. */
  const waiting = useMemo(() => {
    const { scope } = ui;
    return scope.kind === 'building' ? unattachedNodes(state).filter((n) => n.props.building_id === scope.buildingId && n.props.level === scope.level) : [];
  }, [state, ui.scope]); // eslint-disable-line react-hooks/exhaustive-deps

  const doDelete = (heal: boolean) => {
    // An edge deleted between two points linked to other floors goes on those floors too (sync.ts).
    const plan = withSyncMirror(state, ctx, planDelete(state, ctx, ui.selection, heal), ui.selection.filter((id) => id in state.edges));
    if (isError(plan)) return fail(plan.error);
    const reason = planReason(state, plan);
    if (reason !== false) return fail(reason);
    const doomed = buildingsToDelete(state, ui.selection);
    // A building takes everything in it along: show the counts first.
    if (doomed.length > 0) return setDialog({ kind: 'delete-building', plan, items: doomed.map((b) => ({ code: b.code, name: b.name, ...b.preview })) });
    perform(plan);
  };
  /** Every unattached point of this floor in one entry; the ones that cannot be attached are listed with why. */
  const doAttachAll = () => {
    const { plan, failed } = planAttachUnattached(state, ctx, ui.scope);
    if (plan && perform(plan) !== undefined) return;
    if (failed.length > 0) setDialog({ kind: 'attach-report', attached: plan?.steps.length ?? 0, failed: failed.map((f) => ({ label: f.label, reason: f.reason })) });
    else if (!plan) info('이 층에는 연결 안 된 지점이 없습니다.');
  };

  // ---- 끊긴 지점 찾기: found on the state a moment behind (like the checks), ringed on the map, walked through one by one ----
  const checkedState = useDeferredValue(state);
  const broken = useMemo(() => findBroken(checkedState), [checkedState]);
  const brokenSet = useMemo(() => brokenIds(broken), [broken]);
  const brokenFloors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of brokenSet) {
      if (!(id in checkedState.nodes)) continue;
      const label = scopeLabel(featureScope(checkedState, id), checkedState);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || (a.label < b.label ? -1 : 1));
  }, [brokenSet, checkedState]);
  const showBroken = (item: BrokenItem) => {
    locateFeature(item.nodeId);
    patchUi({ panelTab: 'checks' });
    info(`${scopeLabel(featureScope(state, item.nodeId), state)}: ${item.message}`);
  };
  const showNextBroken = () => {
    const next = nextBroken(broken, ui.selection.length === 1 ? ui.selection[0]! : null);
    if (next) showBroken(next);
  };

  const { plans, blocked } = selectionOps;
  /** `soft`: being unable to run is not a mistake of the user's (nothing to undo), so the reason is shown as plain information. */
  const operations: Record<OperationId, OperationState & { run: () => void; soft?: true }> = {
    delete: { blocked: blocked.delete, run: () => doDelete(false) },
    'delete-heal': {
      blocked: ui.selection.some((id) => id in state.nodes) ? blocked.delete : '지점을 지우고 양쪽 구간을 이으려면 지점을 골라 주세요.',
      run: () => doDelete(true),
    },
    merge: { blocked: blocked.merge, run: () => perform(plans.merge) },
    flip: { blocked: blocked.flip, run: () => perform(plans.flip) },
    split: { blocked: blocked.split, run: () => perform(plans.split) },
    undo: { blocked: (outline ? outline.past.length > 0 : history.canUndo()) ? false : '되돌릴 변경이 없습니다.', soft: true, run: () => stepHistory('undo') },
    redo: { blocked: (outline ? outline.future.length > 0 : history.canRedo()) ? false : '다시 할 변경이 없습니다.', soft: true, run: () => stepHistory('redo') },
    'import-survey': { blocked: false, run: () => surveyInput.current?.click() },
    'find-broken': { blocked: broken.length === 0 ? '끊긴 지점이 없습니다.' : false, count: broken.length, soft: true, run: showNextBroken },
    'attach-unattached': {
      blocked: ui.scope.kind !== 'building'
        ? `층을 먼저 보여 주세요(${toolLabel('select-building')}). 이 층의 연결 안 된 지점을 한 번에 잇습니다.`
        : waiting.length === 0 ? '이 층에는 연결 안 된 지점이 없습니다.' : false,
      count: waiting.length,
      soft: true,
      run: doAttachAll,
    },
  };
  /** A toolbar button or its key: run the operation, or say why it cannot run. */
  const runOperation = (id: OperationId) => {
    const op = operations[id];
    if (op.blocked === false) op.run();
    else setNotice({ text: op.blocked, tone: op.soft ? 'info' : 'error' });
  };

  // ---- 현장 기록 불러오기 (docs/mobile/SPEC-mobile.md 5) ----
  useEffect(() => {
    let alive = true;
    fetchSurveyFiles().then(
      (files) => {
        if (alive) setSurveys(loadSurveys(files, session.campusId));
      },
      () => {}, // without the dev server's surveys API the editor works as before
    );
    return () => {
      alive = false;
    };
  }, [session.campusId]);

  /**
   * Keep the survey's file and photos on this PC, then apply its changes as one history entry. A survey that cannot be
   * kept changes nothing. Its elevation measurements (elevation_store.json) go into the campus's elevation store.
   */
  const importSurvey = async (file: File) => {
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch (err) {
      return fail(`파일을 읽지 못했습니다(${Math.round(file.size / 1024 / 1024)} MB). ${(err as Error).message}`);
    }
    const read = readSurveyFile(bytes);
    const refused = (r: { error: string; reasons: string[] }) => (r.reasons.length > 0 ? setDialog({ kind: 'survey-refused', ...r }) : fail(r.error));
    if ('error' in read) return refused(read);
    const planned = planSurveyImport(history.current(), session.campusId, read.survey, ctx);
    if ('error' in planned) return refused(planned);
    try {
      await saveSurvey(read.survey.id, read.text, { names: read.photoNames, read: read.readPhoto });
    } catch (err) {
      return fail(`현장 기록을 저장하지 못해 지도에도 반영하지 않았습니다. ${(err as Error).message}`);
    }
    setSurveys((list) => withSurvey(list, read.survey));
    // The barometer measurements in the zip go into the elevation store; when they cannot, or when the zip itself was
    // missing something, the notice says so.
    const extra: string[] = [];
    let warn = read.missingPhotos.length > 0 || read.phoneMissingPhotos.length > 0 || read.ignored.length > 0;
    if (read.elevationStore !== null) {
      const heights = await elevation.importPhoneStore(read.elevationStore, read.elevationDirtyKeys);
      extra.push(heights.line);
      if (heights.warn) warn = true;
    }
    if (planned.plan && perform(planned.plan) !== undefined) return;
    const lines = [...planned.lines, ...extra];
    if (read.missingPhotos.length > 0) lines.push(`파일에 없는 사진이 ${read.missingPhotos.length}장 있습니다.`);
    if (read.phoneMissingPhotos.length > 0) lines.push(`조사 앱이 내보낼 때 읽지 못한 사진 ${read.phoneMissingPhotos.length}장은 빠졌습니다: ${read.phoneMissingPhotos.slice(0, 3).join(', ')}${read.phoneMissingPhotos.length > 3 ? ' 외' : ''}`);
    if (read.ignored.length > 0) lines.push(`읽지 않은 파일 ${read.ignored.length}개: ${read.ignored.slice(0, 3).join(', ')}${read.ignored.length > 3 ? ' 외' : ''}`);
    setNotice({ text: lines.join(' '), tone: warn ? 'warn' : 'info' });
  };

  /** V on a selected elevator stop: edit its floors; otherwise the 엘리베이터 tool. */
  const startElevator = () => {
    const only = ui.selection.length === 1 ? state.nodes[ui.selection[0]!] : undefined;
    if (only?.props.node_type === 'elevator_stop' && only.props.elevator_id) setDialog({ kind: 'elevator-edit', elevatorId: only.props.elevator_id });
    else setTool('elevator');
  };

  // ---- 측정: lines wait in the session until the next save (not an edit of the map: no Ctrl+Z) ----
  const addObservation = (target: MeasureTarget, form: MeasureForm): string | undefined => {
    const made = makeObservation(target, form, new Date());
    if ('error' in made) return made.error;
    session.pendingObservations.push(made.record);
    setObsRev((v) => v + 1);
    setDialog(null);
    info('측정을 넣었습니다. 저장하면 observations/editor.jsonl에 더해지고, 그다음 npm run calibrate로 보정값을 계산합니다.');
    return undefined;
  };
  const clearPendingMeasures = (target: MeasureTarget) => {
    session.pendingObservations = session.pendingObservations.filter((o) => o.target !== target.target);
    setObsRev((v) => v + 1);
    info('저장 전 측정을 지웠습니다.');
  };

  // ---- 우클릭 메뉴, 다른 층에 복사 (SPEC-v0.2 5.1 작업) ----
  /** The target joins the selection when it was not in it (only it is selected then); the menu opens at the pointer. */
  const onContextMenu = ({ node, edge, building, plaza, breakline, x, y }: { node: EditNode | undefined; edge: EditEdge | undefined; building?: EditBuilding; plaza?: EditPlaza; breakline?: BreaklineHit; x: number; y: number }) => {
    if (breakline) {
      setCtxMenu(null);
      if (lineSel !== breakline.id) selectLine(breakline.id);
      return setLineMenu({ ...breakline, x, y });
    }
    setLineMenu(null);
    const hit = node?.id ?? edge?.id ?? building?.id ?? plaza?.id;
    if (!hit) return setCtxMenu(null);
    if (!ui.selection.includes(hit)) patchUi({ selection: [hit], panelTab: 'properties' });
    setCtxMenu({ x, y });
  };
  /** The one plaza selected (상세 정보 and the right-click menu show the plaza's own fields). */
  const selectedPlaza = ui.selection.length === 1 ? state.plazas[ui.selection[0]!] : undefined;
  /** 평지 도구: the ring drawn becomes a new plaza (selected, 상세 정보 open for its name and height) or a hole. */
  const onPlazaDrawn = (ring: Position[]) => {
    const { plan, plazaId, created } = planPlaza(state, ctx, ring);
    // A new plaza is selected with 상세 정보 open, so its name and height can be typed right away; a hole selects its plaza.
    if (perform(plan) === undefined && plazaId !== null) patchUi({ selection: [plazaId], panelTab: 'properties' });
    void created;
  };
  const editPlaza = (id: string, edits: PlazaEdits): string | undefined => perform(planPlazaEdit(state, id, edits));
  /** The one building selected while the right-click menu is open: it gets the building menu. */
  const contextBuilding = ui.selection.length === 1 ? buildingById(state, ui.selection[0]!) : undefined;
  /** A plan from the building menu: its error stays in the menu, success closes it. */
  const runMenuPlan = (plan: PlanResult): string | undefined => {
    const err = perform(plan);
    if (err === undefined) setCtxMenu(null);
    return err;
  };
  const menuEdit = (edits: MenuEdits) => {
    perform(planMenuEdit(state, ui.selection, edits));
    setCtxMenu(null);
  };
  const runCopy = (levels: number[], joinSync: boolean): string | undefined => {
    if (!copyPanel) return undefined;
    const plan = planCopyToFloors(state, ctx, copyPanel.ids, levels, { joinSync });
    const err = perform(plan);
    if (err === undefined && !isError(plan)) setCopyPanel({ ...copyPanel, result: [`${plan.annotation}: 완료했습니다.`, ...(plan.notices ?? [])] });
    return err;
  };
  const copyFrom = useMemo(() => (copyPanel ? copySource(state, copyPanel.ids) : null), [state, copyPanel]);
  // The window closes when what it was opened for is gone (undo, delete) before it ran.
  useEffect(() => {
    if (!copyPanel || copyPanel.result !== null || !copyFrom || !('error' in copyFrom)) return;
    setCopyPanel(null);
    setNotice({ text: copyFrom.error, tone: 'error' });
  }, [copyPanel, copyFrom]);

  // ---- Saving ----
  /** Write the campus folder. Returns what was written, or null when the person declined to save despite check errors. */
  const persistCampus = async (queued: readonly Override[]) => {
    if (overlayOnly) {
      // 축제 지도: 오버레이 한 파일만 저장한다. 지도(건물·길·평지·측정)를 고친 것이 있으면 저장하지 않는다.
      if (dataDirty || queued.length > 0 || session.pendingObservations.length > 0) throw new Error(FESTIVAL_OVERLAY_ONLY);
      const overlayFile = festival.fileText();
      if (!overlayFile) throw new Error('저장할 축제 오버레이가 없습니다. 축제 패널에서 오버레이를 먼저 만들어 주세요.');
      if ('error' in overlayFile) throw new Error(overlayFile.error);
      const result = await saveCampus(session.campusId, { [overlayFile.path]: overlayFile.text });
      festival.markSaved();
      return result;
    }
    const save = prepareSave(session, state, queued);
    // 축제 오버레이도 같이 저장한다(파일이 없으면 안 쓴다). 문제가 있으면 저장 전에 멈춘다.
    const festivalFile = festival.fileText();
    if (festivalFile && 'error' in festivalFile) throw new Error(festivalFile.error);
    if (save.errorCount > 0 && !window.confirm(`검사 오류가 ${save.errorCount}개 있습니다. 그래도 저장하시겠습니까?`)) return null;
    const files = festivalFile ? { ...save.files, [festivalFile.path]: festivalFile.text } : save.files;
    const result = await saveCampus(session.campusId, files);
    commitSave(session, save);
    if (festivalFile) festival.markSaved();
    setObsRev((v) => v + 1);
    setSavedState(state);
    return result;
  };
  const onSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await persistCampus([]);
      if (result) {
        const removedText = result.removed.length > 0 ? `, 지운 파일 ${result.removed.length}개` : '';
        if (overlayOnly) {
          const cleaned = result.removed.length > 0 ? ` 축제 캠퍼스에 남아 있던 복제 지도 파일 ${result.removed.length}개를 정리했습니다.` : '';
          info(SERVER_MODE
            ? `서버에 축제 오버레이를 저장했습니다.${cleaned} ${SERVER_SAVED_TAIL}`
            : `이 PC에 축제 오버레이를 저장했습니다.${cleaned} ${LOCAL_SAVE_NOTICE}`);
        } else if (SERVER_MODE) {
          const skippedText = result.skipped && result.skipped.length > 0 ? ` 서버에 두지 않는 ${result.skipped.join(', ')}은(는) 올리지 않았습니다(PC 편집기 전용).` : '';
          info(`서버에 저장했습니다(바뀐 파일 ${result.written.length}개${removedText}). ${SERVER_SAVED_TAIL}${skippedText}`);
        } else {
          info(`이 PC에 저장했습니다. 쓴 파일 ${result.written.length}개${removedText}. ${LOCAL_SAVE_NOTICE}`);
        }
      }
    } catch (err) {
      fail((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const reports = useReports({ session, state, saving, setSaving, perform, persistCampus, locateFeature, showPlace, info, fail });

  // ---- Keys (SPEC-v0.2 5.3). Tool and operation keys come from the registry; the rest belong to one tool or to the screen. ----
  const onEscape = () => {
    if (boothDraw) setBoothDraw(false);
    else if (gatePick) setGatePick(false);
    else if (anchorPick !== null) setAnchorPick(null);
    else if (outline) cancelOutline();
    else if (plazaDraft) cancelPlazaEdit();
    else if (plazaMerge) cancelPlazaMerge();
    else if (copyPanel) setCopyPanel(null);
    else if (lineSel) selectLine(null);
    else if (ui.tool === 'strip' && strip.edgeIds.length > 0) setStrip(initialStrip);
    else if (ui.pickFrom) {
      patchUi({ pickFrom: null });
      setNotice(null);
    } else if (ui.selection.length > 0) patchUi({ selection: [] });
    else if (ui.tool !== 'select') setTool('select');
  };
  const selecting = ui.tool === 'select';
  const inDoor = ui.tool === 'door';
  const inStrip = ui.tool === 'strip';
  useShortcuts([
    { key: 's', mod: true, run: () => void onSave() },
    // A selected 고도 단절선 is deleted with Delete / Backspace in any tool.
    { key: 'delete', shift: false, when: lineSel !== null, run: () => lineSel && deleteLine(lineSel) },
    { key: 'backspace', shift: false, when: lineSel !== null, run: () => lineSel && deleteLine(lineSel) },
    { key: 'enter', mod: 'any', when: outline !== null, run: finishOutline },
    { key: 'enter', mod: 'any', when: plazaDraft !== null, run: finishPlazaEdit },
    { key: 'y', mod: true, when: outline !== null || plazaDraft !== null, run: () => stepHistory('redo') },
    ...OPERATIONS.flatMap((o) => [o.key, o.aliasKey].flatMap((k): KeyBinding[] => (
      k ? [{ ...parseKey(k), when: !o.onSelection || selecting, run: () => runOperation(o.id) }] : []
    ))),
    { key: '?', run: () => setHelpOpen(true) },
    { key: '[', shift: false, run: () => stepFloor(-1) },
    { key: ']', shift: false, run: () => stepFloor(1) },
    ...TOOLS.flatMap((t): KeyBinding[] => (
      t.key ? [{ key: t.key.toLowerCase(), shift: false, when: toolAvailable(t.id, ui.scope), run: () => (t.id === 'elevator' ? startElevator() : setTool(t.id)) }] : []
    )),
    { key: '1', when: inDoor, run: () => patchUi({ doorRun: { ...ui.doorRun, step: 1 } }) },
    { key: '2', when: inDoor, run: () => patchUi({ doorRun: { ...ui.doorRun, step: 2 } }) },
    {
      // The door just placed turns into the other one (front <-> back).
      key: 'f', shift: false, when: inDoor,
      run: () => perform(ui.doorRun.lastDoorId ? planFlip(state, [ui.doorRun.lastDoorId]) : { error: '뒤집을 문이 없습니다. 먼저 문을 찍어 주세요.' }),
    },
    { key: 'f', shift: false, when: inStrip, run: () => setStrip((st) => ({ ...st, first: st.last, last: st.first })) },
    { key: 'enter', mod: 'any', when: inStrip && stripStage(strip) === 'numbers', run: runStrip },
    { key: 'escape', mod: 'any', keepDefault: true, run: onEscape },
  ]);

  // ---- What the map shows ----
  /** 건물 3D (floors stacked by height: measured floor planes, then the building's floor height, then 3.9 m) and 지형 3D. */
  const deck = useMemo(
    () => (view3d || terrain3d ? deckLayers({
      state, scope: ui.scope, grid: terrainGrid ?? null, walls: terrainWalls, terrain: terrain3d, buildings: view3d,
      measured: (id) => measuredFloorLevels(elevation.estimates, id),
      exaggeration, routes: routeLines, slopes: elevation.slopes,
      plazas: Object.values(state.plazas).map((p) => ({ id: p.id, rings: p.polygon })), plazaHeights, tiles: terrainTiles,
      roads: terrainRoads,
    }) : []),
    [view3d, terrain3d, terrainGrid, terrainWalls, state, ui.scope, elevation.estimates, exaggeration, routeLines, elevation.slopes, plazaHeights, terrainTiles, terrainRoads],
  );
  /** 지형 3D: the relief as drawn, so clicks and drawing land where the cursor is seen on it. */
  const surface = useMemo(
    // The 1 m tiles where there are some (as the relief is drawn round the plazas), the coarse relief elsewhere.
    () => (terrain3d && terrainGrid ? { ground: fineGround(terrainGrid, terrainTiles, exaggeration), top: terrainTop(terrainGrid) * exaggeration } : null),
    [terrain3d, terrainGrid, terrainTiles, exaggeration],
  );
  const reportsOpen = ui.panelTab === 'reports';
  /**
   * 지도에 넘기는 축제 오버레이 편집 값. 토글이 켜지고 오버레이가 있을 때만 값이 있다(꺼지면 지도가 아무것도 그리지 않고
   * 클릭도 받지 않아 평소 지도 편집을 방해하지 않는다). 함수는 ref로 최신 화면 상태를 본다(값이 바뀜에 따라 다시 만들지 않게).
   */
  const festivalLatest = useRef(festival);
  festivalLatest.current = festival;
  const festivalView = useMemo<FestivalView | null>(() => {
    if (!festival.enabled || !festival.overlay) return null;
    const m = () => festivalLatest.current;
    return {
      overlay: festival.overlay,
      selection: festival.selection,
      onSelect: (hit) => m().select(hit),
      onMoveVertex: (index, to) => m().moveVertex(index, to),
      onMoveItem: (dLng, dLat) => m().moveSelectedBy(dLng, dLat),
      onInsertVertex: (side, at) => m().insertVertex(side, at),
      onRemoveVertex: (index) => m().removeVertex(index),
      boothIds: festival.boothIds,
      onToggleBooth: (boothId) => m().toggleBoothPick(boothId),
      onBoxSelectBooths: (a, b, add) => m().boxSelect(a, b, add),
      onMoveBooths: (dLng, dLat) => m().moveBoothsBy(dLng, dLat),
      snapDrag: (ids, dLng, dLat) => m().snapDrag(ids, dLng, dLat),
      drawBooth: boothDraw,
      onBoothDrawn: (a, b) => {
        setBoothDraw(false);
        m().addBoothRectangle(a, b);
      },
      onPickPoint: festivalPick
        ? (at) => {
          const pick = festivalPick;
          setFestivalPick(null);
          pick.onPick(at);
        }
        : gatePick
        ? (at) => {
          setGatePick(false);
          m().addGateAt(at);
        }
        : anchorPick !== null
          ? (at) => {
            const index = anchorPick;
            setAnchorPick(null);
            setFestivalAnchors((list) => list.map((a, i) => (i === index ? { ...a, map: at } : a)));
          }
          : null,
    };
  }, [festival.enabled, festival.overlay, festival.selection, boothDraw, gatePick, anchorPick, festivalPick]);
  // 토글을 끄면 지도에서 찍던 모드도 같이 끈다.
  useEffect(() => {
    if (festival.enabled) return;
    setBoothDraw(false);
    setGatePick(false);
    setAnchorPick(null);
    setFestivalPick(null);
    setFestivalPhoto(false);
  }, [festival.enabled]);
  const highlight = useMemo(
    () => new Set([ui.pickFrom, ...ui.selection, ...(inStrip ? strip.edgeIds : []), ...(reportsOpen ? reports.highlight : [])].filter((id): id is string => !!id)),
    [ui.pickFrom, ui.selection, inStrip, strip.edgeIds, reportsOpen, reports.highlight],
  );

  /** What stays on the map while 강의실 자동 연결 is being set up: the two clicked places, then the doors the row would place (core's own layout). */
  const stripShown = useMemo(() => {
    if (!inStrip) return { shapes: null, status: null };
    const input = stripInput(strip);
    if (input) {
      const pv = stripPreview(state, { ...input, count: Number.isFinite(input.count) ? input.count : 0 });
      return { shapes: pv.shapes, status: pv.text };
    }
    const points = [strip.first, strip.last].filter((p): p is [number, number] => p !== null);
    return {
      shapes: { type: 'FeatureCollection' as const, features: points.map((p) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: p }, properties: { role: 'door' } })) },
      status: null,
    };
  }, [inStrip, state, strip]);

  /** Second click of 출입구 연결 picks an outdoor point; everything else picks on the floor being shown. */
  const canPick = useCallback((n: EditNode) => {
    if (ui.tool === 'portal' && ui.pickFrom) return n.props.building_id === null;
    return ui.tool === 'select' ? nodeStrong(n, ui.scope) : nodeInScope(n, ui.scope);
  }, [ui.tool, ui.pickFrom, ui.scope]);

  const counts = useMemo(() => ({
    nodes: Object.values(state.nodes).filter((n) => nodeInScope(n, ui.scope)).length,
    edges: Object.values(state.edges).filter((e) => edgeInScope(state, e, ui.scope)).length,
  }), [state, ui.scope]);

  const floorBuilding = ui.selectedBuildingId ? buildingById(state, ui.selectedBuildingId) : undefined;
  /** The first click of 연결통로 / 에스컬레이터 while its small window is open. */
  const crossFrom = toolDef(ui.tool).cross && ui.pickFrom ? state.nodes[ui.pickFrom] : undefined;
  const one = ui.selection.length === 1 ? propsOf(state, ui.selection[0]!) : undefined;
  /** 길 폭: the selected outdoor edges (one or several), set together from the properties panel. */
  const widthIds = widthTargets(state, ui.selection);
  const editProps = (edits: CommonEdits) => {
    if (!one) return;
    const patch = propsPatch(one.props, edits);
    if (patch) perform(planSetProps(state, one.id, patch), 'flight_sec' in patch ? `${one.id}:flight_sec` : undefined);
  };

  /** The building outline selected: its name, code and floors. The selection and the shown floor follow a new code. */
  const selectedBuilding = one?.props.kind === 'building' ? buildingById(state, one.id) : undefined;
  const renameSelected = (newCode: string) => {
    if (!selectedBuilding) return undefined;
    const { id, props } = selectedBuilding;
    const err = perform(planRenameBuilding(ctx, props.code, newCode));
    if (err === undefined) setUi((u) => followBuildingRename(u, id, `bldg_${newCode.trim()}`));
    return err;
  };

  /** What each tab of the side panel shows. */
  const panels: Record<PanelTab, () => ReactNode> = {
    properties: () => (selectedLine ? (
      <BreaklinePanel
        line={selectedLine}
        title={breaklineTitle(elevation.breaklines, selectedLine.id)}
        onSide={(side) => setLineSide(selectedLine.id, side)}
        onDrop={(dropM) => setLineDrop(selectedLine.id, dropM)}
        onDelete={() => deleteLine(selectedLine.id)}
        onClose={() => selectLine(null)}
      />
    ) : (
      <>
        {selectedBuilding && (
          <BuildingPanel
            building={selectedBuilding}
            onName={(name) => perform(planSetBuildingName(state, selectedBuilding.props.code, name))}
            onRename={renameSelected}
            onLevels={(levels) => perform(planSetBuildingLevels(selectedBuilding.props.code, levels))}
            onPlinthFloors={(text) => perform(planSetPlinthFloors(state, selectedBuilding.props.code, text))}
            renameBlocked={(newCode) => renameBlocked(state, ctx, selectedBuilding.props.code, newCode)}
            removeBlocked={(level) => levelRemoveBlocked(state, selectedBuilding.props.code, level)}
            onEditOutline={(level) => beginOutline({ buildingId: selectedBuilding.id, level })}
            onResetOutline={(level) => perform(planResetOutline(state, selectedBuilding.id, level))}
          />
        )}
        {selectedPlaza ? (
          <PlazaPanel
            key={selectedPlaza.id}
            plaza={selectedPlaza}
            onEdit={(edits) => editPlaza(selectedPlaza.id, edits)}
            onRemoveHole={(index) => perform(planRemovePlazaHole(state, selectedPlaza.id, index))}
            onDelete={() => perform(planDeletePlaza(state, ctx, selectedPlaza.id))}
            onEditShape={() => beginPlazaEdit(selectedPlaza.id)}
            onMerge={beginPlazaMerge}
          />
        ) : (
          <PropertiesPanel
            feature={one}
            selectedCount={ui.selection.length}
            onEdit={editProps}
            onFlag={(flag, on) => one && perform(planElevationFlag(state, one.id, flag, on))}
            widthEdges={widthIds.map((id) => state.edges[id]!.props.width_m)}
            onWidth={(width) => perform(planEdgeWidth(state, widthIds, width))}
          />
        )}
        {one && <SurveyNotes notes={surveyNotes(surveys, one.id, state)} />}
        {measure && measureTarget && !selectedPlaza && (
          <MeasurePanel
            summary={measure}
            pending={'target' in measureTarget ? session.pendingObservations.filter((o) => o.target === measureTarget.target).length : 0}
            onAdd={() => 'target' in measure && setDialog({ kind: 'measure', target: measure.target, directions: measure.directions.map((d) => d.direction) })}
            onClearPending={() => 'target' in measureTarget && clearPendingMeasures(measureTarget)}
          />
        )}
      </>
    )),
    checks: () => (
      <ChecksPanel
        result={checks}
        onLocate={locateFeature}
        broken={broken}
        brokenFloors={brokenFloors}
        onBroken={showBroken}
        onNextBroken={showNextBroken}
        onConnectNear={(item) => perform(planConnectNear(state, ctx, item))}
      />
    ),
    routes: () => (
      <RoutePanel
        places={places}
        fromId={ui.routeFrom}
        toId={ui.routeTo}
        fromPoint={ui.routeFromPoint !== null}
        toPoint={ui.routeToPoint !== null}
        picking={ui.routePick}
        results={routeResults}
        shown={routeShown}
        nearest={nearest}
        nearestGender={ui.nearestGender}
        warnings={graph?.warnings ?? []}
        notices={routeNotices}
        plazaName={(id) => state.plazas[id]?.props.name ?? id}
        onPick={(end, id) => patchUi(end === 'from'
          ? { routeFrom: id, routeFromPoint: null, routePick: null, routeShown: null }
          : { routeTo: id, routeToPoint: null, routePick: null, routeShown: null, nearest: null })}
        onDirect={(end) => {
          patchUi({ routePick: ui.routePick === end ? null : end });
          info(`지도에서 ${end === 'from' ? '출발' : '도착'} 위치를 눌러 주세요.`);
        }}
        onNearest={(kind) => patchUi({ nearest: kind, routeTo: null, routeToPoint: null, routePick: ui.routePick === 'to' ? null : ui.routePick })}
        onNearestGender={(gender) => patchUi({ nearestGender: gender })}
        onToggle={(kind) => patchUi({ routeShown: routeShown.includes(kind) ? routeShown.filter((k) => k !== kind) : [...routeShown, kind] })}
      />
    ),
    reports: () => <ReportsPanel state={state} {...reports.panel} />,
  };

  return (
    <div className="app">
      <input
        ref={surveyInput}
        type="file"
        accept=".zip,.json,application/zip,application/json"
        className="visually-hidden-input"
        aria-label="현장 기록 파일"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // the same file can be chosen again
          if (file) void importSurvey(file);
        }}
      />
      <Toolbar
        ui={ui}
        operations={operations}
        toolForm={ui.tool === 'outline' && outline ? (
          <OutlineForm
            draft={outline}
            buildingName={buildingById(state, outline.buildingId)?.props.name ?? outline.code}
            ownOutline={outline.level !== null && buildingById(state, outline.buildingId)?.props.floor_outlines?.[String(outline.level)] !== undefined}
            onUndo={() => stepHistory('undo')}
            onRedo={() => stepHistory('redo')}
            onReset={resetOutline}
            onCancel={cancelOutline}
            onDone={finishOutline}
          />
        ) : plazaDraft ? (
          <PlazaEditForm
            draft={plazaDraft}
            state={state}
            problem={draftProblem(plazaDraft)}
            onUndo={() => stepHistory('undo')}
            onRedo={() => stepHistory('redo')}
            onCancel={cancelPlazaEdit}
            onDone={finishPlazaEdit}
          />
        ) : plazaMerge ? (
          <PlazaMergeForm state={state} first={plazaMerge.first} onCancel={cancelPlazaMerge} />
        ) : inStrip ? (
          <StripForm
            strip={strip}
            status={stripShown.status}
            onChange={(patch) => setStrip((st) => ({ ...st, ...patch }))}
            onRun={runStrip}
            onReset={() => setStrip(initialStrip)}
          />
        ) : ui.tool === 'breakline' ? <BreaklineForm lines={elevation.breaklines} selected={lineSel} onSelect={selectLine} onRemove={deleteLine} /> : undefined}
        campusName={session.meta.name}
        canSave={dirty || pendingMeasures > 0}
        saving={saving}
        onTool={setTool}
        onOperation={runOperation}
        onChange={patchUi}
        onSave={() => void onSave()}
        onHelp={() => setHelpOpen(true)}
        festivalOn={festival.enabled}
        festivalDirty={festival.dirty}
        onFestival={() => {
          // 켜면 그리기 도구(펜)를 먼저 끈다: 지도 클릭이 축제 편집으로 가므로 그리던 도형이 겹치지 않게.
          if (!festival.enabled && (ui.tool === 'path' || ui.tool === 'building' || ui.tool === 'plaza' || ui.tool === 'breakline')) setTool('select');
          festival.toggle();
        }}
      />
      <div className="map-area">
        <MapView
          state={state}
          center={session.meta.center}
          limits={session.meta.map_limits}
          tool={ui.tool}
          outdoorKind={ui.outdoorKind}
          pathShape={ui.pathShape}
          pathFinish={ui.pathFinish}
          basemap={ui.basemap}
          scope={ui.scope}
          activeBuildingId={ui.scope.kind === 'building' ? ui.scope.buildingId : ui.selectedBuildingId}
          highlight={highlight}
          broken={brokenSet}
          routeFocus={routeFocus}
          canPick={canPick}
          routes={routeLines}
          focus={focus}
          hover={toolDef(ui.tool).attachPreview ? (pos, sc) => doorPreview(state, pos, sc) : null}
          previewShapes={stripShown.shapes}
          onPathDrawn={onPathDrawn}
          onBreaklineDrawn={drawnLine}
          breaklineEdit={breaklineEdit}
          breaklines={elevation.breaklineShapes}
          slopes={elevation.slopes}
          onPolygonDrawn={(ring) => (ui.tool === 'plaza' ? onPlazaDrawn(ring) : setDialog({ kind: 'building', ring }))}
          onPlazaDraft={(first) => info(plazaDraftMessage(state, first))}
          onMapClick={(click) => {
            // 경로 테스트 → 직접 선택: the click is the route's end, snapped to the nearest edge there.
            if (ui.panelTab === 'routes' && ui.routePick) {
              const point = { at: click.position, scope: click.scope };
              setNotice(null);
              return patchUi(ui.routePick === 'from'
                ? { routeFromPoint: point, routeFrom: null, routePick: null, routeShown: null }
                : { routeToPoint: point, routeTo: null, routePick: null, routeShown: null, nearest: null });
            }
            onToolClick[ui.tool]?.(click);
          }}
          onContextMenu={onContextMenu}
          outline={outlineView}
          plazaEdit={plazaEditView}
          plazaMerge={plazaMergeView}
          snapPlaza={ui.tool === 'add-node' && (effectiveAddKind(ui) === 'outdoor' || effectiveAddKind(ui) === 'poi')}
          plazaPick={ui.tool === 'portal' && ui.pickFrom !== null}
          tilt={view3d || terrain3d}
          deck={deck}
          surface={surface}
          photoPins={photos.pins.pins}
          photoPinOpen={photos.open}
          onPhotoPin={(nodeId) => photos.setOpen(photos.open === nodeId ? null : nodeId)}
          onBoxSelect={onBoxSelect}
          beginDrag={beginDrag}
          beginHandleDrag={beginHandleDrag}
          onHandleRefused={fail}
          onDragEnd={onDragEnd}
          festival={festivalView}
        />
        {festival.enabled && festival.overlay && (
          <FestivalPanel
            manager={festival}
            campusName={session.meta.name}
            onClose={festival.toggle}
            onOpenPhoto={() => setFestivalPhoto((open) => !open)}
            boothDraw={boothDraw}
            onBoothDraw={setBoothDraw}
            gatePick={gatePick}
            onGatePick={setGatePick}
            photoOpen={festivalPhoto}
            pickMap={(purpose, onPick) => setFestivalPick((cur) => (cur?.purpose === purpose ? null : { purpose, onPick }))}
            picking={festivalPick?.purpose ?? null}
            buildings={festivalBuildings}
            center={session.meta.center}
          />
        )}
        {festival.enabled && festivalPhoto && festival.overlay && (
          <FestivalPhoto
            campusId={session.campusId}
            festivalId={festival.overlay.festival_id ?? null}
            name={festival.overlay.name ?? null}
            gates={festival.overlay.gates}
            buildings={festivalBuildings}
            center={session.meta.center}
            anchors={festivalAnchors}
            onAnchors={(list) => { setFestivalAnchors(list); setAnchorPick(null); }}
            anchorPick={anchorPick}
            onPickMap={setAnchorPick}
            onApply={(overlay, warnings) => {
              festival.applyDraft(overlay, warnings, (q) => window.confirm(q));
              setFestivalPhoto(false);
              setAnchorPick(null);
            }}
            onClose={() => { setFestivalPhoto(false); setAnchorPick(null); }}
          />
        )}
        {crossFrom && (
          <CrossPicker
            tool={ui.tool as 'bridge' | 'escalator'}
            state={state}
            fromId={crossFrom.id}
            scope={ui.scope}
            pick={ui.crossPick}
            onPick={(patch) => patchUi({ crossPick: { ...ui.crossPick, ...patch } })}
            onShow={(scope) => showFloor(scope, true)}
            onCancel={() => patchUi({ pickFrom: null })}
          />
        )}
        {copyPanel && copyFrom && ('error' in copyFrom
          // What was copied may be gone again (undo): the result stays readable until the window is closed.
          ? copyPanel.result && <CopyPanel buildingName="" fromLevel={0} levels={[]} summary="" result={copyPanel.result} onRun={() => undefined} onClose={() => setCopyPanel(null)} />
          : (
            <CopyPanel
              key={copyPanel.ids.join(',')}
              buildingName={buildingById(state, copyFrom.buildingId)?.props.name ?? ''}
              fromLevel={copyFrom.level}
              levels={copyTargets(state, copyFrom.buildingId, copyFrom.level)}
              summary={selectionSummary(state, copyPanel.ids)}
              result={copyPanel.result}
              onRun={runCopy}
              onClose={() => setCopyPanel(null)}
            />
          ))}
        <HistoryButtons blocked={{ undo: operations.undo.blocked, redo: operations.redo.blocked }} onRun={runOperation} />
        <View3DButton on={view3d} onToggle={() => {
          setView3d((v) => !v);
          info(view3d ? '건물 3D를 껐습니다.' : '건물 3D입니다. 층을 층고대로 쌓았고, 지금 보는 층은 노란색입니다. 건물과 층을 고르면 그 층의 지점과 길, 다른 층과 잇는 엘리베이터·계단이 높이대로 보입니다.');
        }} />
        {(view3d || terrain3d) && <ExaggerationControl value={exaggeration} onChange={setExaggeration} />}
        <TerrainButton
          on={terrain3d}
          source={terrain3d && terrainGrid ? terrainGrid.source : null}
          range={terrain3d && terrainGrid ? terrainRange(terrainGrid) : null}
          onToggle={toggleTerrain}
        />
        <PhotoButton manager={photos} onUnavailable={info} />
        {photos.on && (photos.message || photos.pins.elsewhere > 0 || photos.pins.missing > 0) && (
          <p className={`photo-status${photos.message?.tone === 'error' ? ' photo-status-error' : ''}`} role="status">
            {photos.message?.text ?? [
              photos.pins.elsewhere > 0 ? `다른 층·범위의 사진 ${photos.pins.elsewhere}장` : null,
              photos.pins.missing > 0 ? `지도에 없는 지점의 사진 ${photos.pins.missing}장` : null,
            ].filter(Boolean).join(' · ')}
          </p>
        )}
        {photoPin && <PhotoPanel pin={photoPin} manager={photos} floor={scopeLabel(ui.scope, state)} onDelete={setPhotoDelete} />}
        {photoDelete && <DeletePhotoDialog photoId={photoDelete.id} onCancel={() => setPhotoDelete(null)} onConfirm={() => { const row = photoDelete; setPhotoDelete(null); void photos.remove(row); }} />}
        {floorBuilding && !crossFrom && (
          <FloorPicker
            building={floorBuilding}
            scope={ui.scope}
            onPick={(level) => showFloor({ kind: 'building', buildingId: floorBuilding.id, level }, toolDef(ui.tool).cross)}
            onOutdoor={() => showFloor(OUTDOOR)}
            broken={brokenByLevel(checkedState, brokenSet, floorBuilding.id)}
            onOutline={ui.tool === 'outline' ? null : (level) => beginOutline({ buildingId: floorBuilding.id, level })}
          />
        )}
      </div>
      <SidePanel tab={ui.panelTab} onTab={(panelTab) => patchUi({ panelTab, ...dropImported(), ...(panelTab !== 'routes' ? { routePick: null } : {}) })} badges={{ checks: checks.errors.length, reports: reports.badge }}>
        {panels[ui.panelTab]()}
      </SidePanel>
      <StatusBar
        scopeLabel={scopeLabel(ui.scope, state)}
        nodes={counts.nodes}
        edges={counts.edges}
        dirty={dirty}
        saveTarget={saveTargetNotice()}
        notice={notice}
        hint={ui.tool in TOOL_OPTIONS ? toolDef(ui.tool).hint : null}
        elevation={SERVER_MODE
          ? { count: 0, busy: false, onRecompute: () => info(PC_ONLY), dhCount: 0, onOpenDh: () => info(PC_ONLY), pcOnly: PC_ONLY }
          : { count: elevation.count, busy: elevation.busy, onRecompute: elevation.recompute, dhCount: elevation.dhEdges.length, onOpenDh: () => setDhOpen(true) }}
      />

      {ctxMenu && contextBuilding && (
        <BuildingContextMenu
          key={contextBuilding.id}
          x={ctxMenu.x}
          y={ctxMenu.y}
          summary={selectionSummary(state, ui.selection)}
          name={contextBuilding.props.name}
          levels={contextBuilding.props.levels}
          floorHeight={contextBuilding.props.ext?.floor_height_m}
          plinthFloors={plinthFloors(contextBuilding)}
          onPlinthFloors={(text) => runMenuPlan(planSetPlinthFloors(state, contextBuilding.props.code, text))}
          onName={(name) => runMenuPlan(planSetBuildingName(state, contextBuilding.props.code, name))}
          onLevels={(levels) => runMenuPlan(planSetBuildingLevels(contextBuilding.props.code, levels))}
          onFloorHeight={(text) => runMenuPlan(planSetFloorHeight(state, contextBuilding.props.code, text))}
          onEditOutline={() => {
            setCtxMenu(null);
            beginOutline({ buildingId: contextBuilding.id, level: null });
          }}
          deleteBlocked={blocked.delete}
          onDelete={() => {
            setCtxMenu(null);
            doDelete(false);
          }}
          onClose={() => setCtxMenu(null)}
        />
      )}
      {ctxMenu && selectedPlaza && (
        <PlazaContextMenu
          key={selectedPlaza.id}
          x={ctxMenu.x}
          y={ctxMenu.y}
          title={plazaLabel(selectedPlaza)}
          name={selectedPlaza.props.name}
          surface={selectedPlaza.props.surface}
          fixedHeight={selectedPlaza.props.fixed_height_m}
          holes={selectedPlaza.polygon.length - 1}
          onName={(name) => runMenuPlan(planPlazaEdit(state, selectedPlaza.id, { name }))}
          onSurface={(surface) => runMenuPlan(planPlazaEdit(state, selectedPlaza.id, { surface: surface as NonNullable<PlazaEdits['surface']> | null }))}
          onHeight={(height) => runMenuPlan(planPlazaEdit(state, selectedPlaza.id, { height }))}
          onRemoveHole={(index) => runMenuPlan(planRemovePlazaHole(state, selectedPlaza.id, index))}
          onDelete={() => runMenuPlan(planDeletePlaza(state, ctx, selectedPlaza.id))}
          onClose={() => setCtxMenu(null)}
        />
      )}
      {ctxMenu && ui.selection.length > 0 && !contextBuilding && !selectedPlaza && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          summary={selectionSummary(state, ui.selection)}
          fields={menuFields(state, ui.selection)}
          copyBlocked={copyBlocked(state, ui.selection)}
          deleteBlocked={blocked.delete}
          synced={syncedIn(state, ui.selection).length}
          onUnsync={() => {
            setCtxMenu(null);
            perform(planUnsync(state, ui.selection));
          }}
          onEdit={menuEdit}
          onCopy={() => {
            setCtxMenu(null);
            setCopyPanel({ ids: [...ui.selection], result: null });
          }}
          onDelete={() => {
            setCtxMenu(null);
            doDelete(false);
          }}
          onClose={() => setCtxMenu(null)}
        />
      )}
      {lineMenu && (() => {
        const line = elevation.breaklines.find((b) => b.id === lineMenu.id);
        if (!line) return null;
        const close = () => setLineMenu(null);
        return (
          <BreaklineContextMenu
            key={`${lineMenu.id}:${lineMenu.x}:${lineMenu.y}`}
            x={lineMenu.x}
            y={lineMenu.y}
            title={breaklineTitle(elevation.breaklines, line.id)}
            lowSide={line.lowSide}
            dropM={line.dropM}
            points={line.coordinates.length}
            point={lineMenu.point}
            onSegment={lineMenu.segment !== undefined}
            onDrop={(dropM) => {
              close();
              setLineDrop(line.id, dropM);
            }}
            onSide={(side) => {
              close();
              setLineSide(line.id, side);
            }}
            onAddPoint={() => {
              close();
              const seg = lineMenu.segment;
              if (seg) breaklineEdit.onInsertPoint(line.id, seg.index, seg.at);
            }}
            onRemovePoint={() => {
              close();
              const left = lineMenu.point === undefined ? null : removeBreaklinePoint(breaklinePositions(line), lineMenu.point);
              if (left && 'error' in left) fail(left.error);
              else if (left) elevation.updateBreakline(line.id, { coordinates: left }, '꺾은점을 지웠습니다.');
            }}
            onDelete={() => deleteLine(line.id)}
            onClose={close}
          />
        );
      })()}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {dhOpen && <DhEdgesDialog rows={elevation.dhEdges} onDelete={elevation.deleteDhEdge} onClose={() => setDhOpen(false)} />}
      {dialog && (
        <AppDialogs
          dialog={dialog}
          state={state}
          ctx={ctx}
          perform={perform}
          followScope={followScope}
          addObservation={addObservation}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
