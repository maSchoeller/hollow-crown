/**
 * The world map, the hub of the campaign (concept/25-ux/mockups/03-weltkarte.html, stories 5.2 and 5.3): Valmora as a flat
 * painted picture you pan and zoom, the stones of the nodes on it (places from `content/world/valmora.yaml`), the act pill,
 * the purse, the round menu, the bar of four stones, and the node card with "Aufstellung" and "Aufbrechen".
 * The picture moves by CSS transform: the overview picture with the 3 × 3 tiles over it, the town pictures on their plateaus
 * and the fog of later acts (story 15.7) move with it; stones, paths and region names are HTML over it that follow their places.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../i18n';
import { objectivesOf } from '../../core/battle/difficultyMap';
import { goalKey, turnLimitOf } from '../../ui/goalText';
import { actFinished, actOf, armyOverLimit, backupDueAct, availableNodes, findNode, nodesUpTo, nodeLevel, bountyMaterialId, conditionContext, hauntGold, hauntHalved, hauntMap, itemDef, storyNodeOf, wantedList } from '../../core';
import { assetUrl } from '../../render/shared/assets';
import { Toast } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { Amount, Piece, PrimaryButton, SecondaryButton, Wallet } from '../../ui/pieces';
import { audio } from '../audio';
import { nodeShort } from '../campaignInfo';
import { advanceToToday, playHaunt, playNode } from '../state/flow';
import { contentRevision, loadingActPack, mapInBuild, nextActInBuild, packNeededFor } from '../state/packs';
import { ActTitle } from './ActTitle';
import { BackupSheet } from './BackupSheet';
import { PackRing, PackWait } from './PackStatus';
import { screen } from '../state/screen';
import { campaign, campaignCommand, data } from '../state/session';
import { SaveSheet } from './SaveSheet';
import { UnitHead } from './unitArt';
import { clampView, focusView, fogAreas, fogMask, homeAt, labelOf, levelFor, mapNotice, moreMissionsFollow, placeOf, roadsOf, screenOf, siteImage, stepScale, stonesOf, veilAreas, zoomAround, type Loaded, type MapView, type Screen } from './worldMapView';
import './WorldMap.css';

/** Where on the screen (share of the height) a chosen node comes to rest above the card, and the first view's node. */
const REST_Y = 0.3;
const START_Y = 0.42;
/** The picture may be pushed this far past its top and bottom edge (px): out from under the HUD pills and the bar of stones. */
const PAD = { top: 80, bottom: 64 };
/** While a node card is open the picture may come up to the card's top edge, so places at the south edge can rise above it. */
const CARD_PAD = { top: 80, bottom: 200 };
/** Spread of two fingers (ratio) that switches the zoom step. */
const PINCH_STEP = 1.3;
/** Pointer travel (px) after which a press counts as a drag and not as a tap. */
const DRAG_THRESHOLD = 6;
/** how long the click after a drag is swallowed at most (ms) */
const SWALLOW_MS = 350;
/** Fastest glide (px per frame) after a drag. */
const MAX_GLIDE = 24;
/** Horizontal distance of open stones that share a place (CSS px). */
const FAN_PX = 46;
/** Share of the release speed that is kept per frame while the map glides on after a drag. */
const INERTIA_DECAY = 0.92;

/** Icon of the goal chip per victory type. */
const GOAL_ICON: Record<string, string> = { rout: 'attack', boss: 'attack', reach: 'target', seize: 'seize', defend: 'shield', survive: 'wait', escape: 'escape', escort: 'escape', treasure: 'chest' };

/** The channels of a computed CSS colour (`rgb(r, g, b)`); the fog falls back to white. */
const cssColor = (c: string): [number, number, number] => {
  const m = c.match(/\d+(\.\d+)?/g);
  return m && m.length >= 3 ? [Number(m[0]), Number(m[1]), Number(m[2])] : [255, 255, 255];
};

/** A chosen haunt is `haunt:<id>` in the selection (a node is its plain id). */
const HAUNT = 'haunt:';

export function WorldMap() {
  const c = campaign.value!;
  const act = actOf(c);
  // the nodes of every act up to the running one (story 11.1): done ones stay on the map
  const nodes = nodesUpTo(data, act);
  // a node whose map is in no pack of this build is a placeholder (story 11.1): the map does not offer it
  const open = availableNodes(data, c)
    .filter((n) => mapInBuild(n.map))
    .map((n) => n.id);
  const knowsWanted = wantedList(data, c).length > 0;
  const shown = nodes.filter((n) => c.completed.includes(n.id) || open.includes(n.id));
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // the overview picture first, then the sharp level over it; once that shows the overview goes (story 15.12), if it fails the
  // overview stays (fallback); the map counts as there as soon as either shows
  const [loaded, setLoaded] = useState<Loaded>('loading');
  const [sharp, setSharp] = useState<Loaded>('loading');
  // town pictures that failed to load (by picture name): a variant falls back to the base picture, the base to a place sign
  const [missingSites, setMissingSites] = useState<readonly string[]>([]);
  const pan = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const paths = useRef<SVGSVGElement>(null);
  const fogCanvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => audio.music('worldmap'), []);

  // a new day (story 5.4): on opening the map and when the app comes back to it; new day packets show a short hint
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      const e = advanceToToday();
      if (e && e.packets.length && e.haunts > 0) setToast(t('ui.map.newDay', { n: e.haunts, time: `${data.balance.day.resetHour}:00` }));
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  const world = data.world;
  const conf = data.render.worldMap;
  const size = world.size;
  const home = homeAt(world, c.home.kind);
  /** where the stone of a node points (a node without a place falls back to the home), or of the story node of a haunt's map (`haunt:<id>`) */
  const atOf = (id: string): [number, number] | undefined => {
    if (!id.startsWith(HAUNT)) return placeOf(world, id)?.at ?? home;
    const h = c.haunts.find((x) => x.id === id.slice(HAUNT.length));
    const n = h && storyNodeOf(data, h.map);
    return n ? (placeOf(world, n.id)?.at ?? home) : undefined;
  };
  // places with a stone (open or done): roads to them are full, and from act 2 the others stay under a fog patch (story 11.3)
  const known = new Set(shown.flatMap((n) => placeOf(world, n.id)?.id ?? []));
  const veils = veilAreas(world, act, known, conf.veil);
  const fog = [...fogAreas(world, act), ...veils];
  // story 11.3: the title card of a new act, once, as soon as the act's pack (which holds its title) is there; until it is
  // closed the map keeps the fog of the act before, then that fog fades (`lift`)
  void contentRevision.value;
  const titleDue = act > c.actTitleSeen && !!data.acts[act];
  const [lift, setLift] = useState<'title' | 'lifting' | null>(titleDue ? 'title' : null);
  useEffect(() => {
    if (titleDue && lift === null) setLift('title');
  }, [titleDue]);
  const closeTitle = () => {
    if (lift !== 'title') return;
    campaignCommand({ type: 'markActTitleSeen', act });
    setLift('lifting');
  };
  // the fading fog goes when its transition ends; a fallback in case the browser skips it (reduced motion, hidden tab)
  useEffect(() => {
    if (lift !== 'lifting') return;
    const done = window.setTimeout(() => setLift(null), conf.fogLiftMs * 2);
    return () => window.clearTimeout(done);
  }, [lift]);
  const liftCanvas = useRef<HTMLCanvasElement>(null);
  // the level of the picture that is not upscaled at the nearest zoom on this screen (story 15.12); a bigger screen (rotation)
  // raises it, it never drops back
  const levelOf = (scr: Screen) => levelFor(world, scr, conf, window.devicePixelRatio || 1);
  const [level, setLevel] = useState(() => levelOf({ w: window.innerWidth, h: window.innerHeight }));
  const sharpSrc = level > world.levels[0]! ? assetUrl(`world/${world.image}_${level}.webp`) : null;
  // without a sharp level the overview alone decides the notice
  const notice = mapNotice(loaded, sharpSrc ? sharp : 'failed');

  // the fog of later acts: a small mask from the areas, drawn once per act (and set of fog patches) into a canvas stretched over the picture
  const drawFog = (cv: HTMLCanvasElement | null, areas: Array<Array<[number, number]>>) => {
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    const { px, blur, alpha } = conf.fog;
    const m = fogMask(areas, px, blur);
    const [r, gr, b] = cssColor(getComputedStyle(cv).color);
    const img = g.createImageData(px, px);
    for (let i = 0; i < m.length; i++) img.data.set([r, gr, b, Math.round(m[i]! * alpha * 255)], i * 4);
    g.putImageData(img, 0, 0);
  };
  const fogKey = `${act}|${veils.length}|${[...known].sort().join(',')}`;
  useEffect(() => drawFog(fogCanvas.current, fog), [fogKey]);
  // the fog of the act before, over the new act's map while the title card shows and while it fades
  const liftOn = lift !== null;
  useEffect(() => {
    if (liftOn) drawFog(liftCanvas.current, fogAreas(world, act - 1));
  }, [liftOn, act]);
  const conds = conditionContext(data, c);
  const stones = stonesOf(
    world,
    shown.map((n) => n.id),
    open,
    c.completed,
    home,
  );
  // the act is over (story 7.3): the backup reminder, once; and without the next act in this build its region says "coming soon"
  const finished = actFinished(data, c);
  // the reminder belongs to the act that was finished: with act 2 released the company is already in it when it is due
  const backupAct = backupDueAct(data, c);
  const waiting = moreMissionsFollow(open.length, finished, loadingActPack() !== null);
  const soonAct = finished && !nextActInBuild() ? act + 1 : null;

  // the view: where the picture lies (offset and scale) and the zoom step; every change puts the HTML pieces over their places
  const view = useRef<MapView>({ x: 0, y: 0, s: 1 });
  const step = useRef(0);
  const tween = useRef(0);
  const chosen = useRef<string | null>(null);
  const pad = () => (chosen.current ? CARD_PAD : PAD);
  const screenSize = (): Screen => ({ w: pan.current?.clientWidth ?? 1, h: pan.current?.clientHeight ?? 1 });
  // the scale the HTML pieces were last laid out for: dragging only moves two layers (picture and pieces) by a transform, so the
  // browser composites and neither lays out nor paints (story 15.12); the pieces move to their places only when the scale changes
  const laidOut = useRef(0);
  const layOut = (s: number) => {
    const root = layer.current;
    if (!root) return;
    laidOut.current = s;
    // in the layer's own pixels: the layer itself is moved by the view's offset (apply)
    const at = (x: number, y: number) => screenOf({ x: 0, y: 0, s }, size, [x, y]);
    for (const el of root.querySelectorAll<HTMLElement>('[data-x]')) {
      const [x, y] = at(Number(el.dataset.x), Number(el.dataset.y));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }
    if (paths.current) {
      paths.current.style.width = `${size[0] * s}px`;
      paths.current.style.height = `${size[1] * s}px`;
    }
    for (const line of root.querySelectorAll<SVGLineElement>('line[data-a]')) {
      const [ax, ay] = at(...(line.dataset.a!.split(',').map(Number) as [number, number]));
      const [bx, by] = at(...(line.dataset.b!.split(',').map(Number) as [number, number]));
      line.setAttribute('x1', String(ax));
      line.setAttribute('y1', String(ay));
      line.setAttribute('x2', String(bx));
      line.setAttribute('y2', String(by));
    }
  };
  // pieces that a render adds (a haunt, the card's stone) get their place at once, not only at the next zoom
  useLayoutEffect(() => layOut(view.current.s));
  const apply = () => {
    const v = view.current;
    if (picture.current) picture.current.style.transform = `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.s})`;
    if (v.s !== laidOut.current) layOut(v.s);
    if (layer.current) layer.current.style.transform = `translate3d(${v.x}px, ${v.y}px, 0)`;
  };
  const stopTween = () => {
    cancelAnimationFrame(tween.current);
    tween.current = 0;
  };
  const set = (v: MapView) => {
    stopTween();
    view.current = clampView(v, screenSize(), size, pad());
    apply();
  };
  /** glide to a view in `zoomMs` (ease out) */
  const glide = (to: MapView) => {
    stopTween();
    const from = view.current;
    const start = performance.now();
    const tick = (now: number) => {
      const k = conf.zoomMs <= 0 ? 1 : Math.min(1, (now - start) / conf.zoomMs);
      const e = 1 - (1 - k) ** 3;
      view.current = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s: from.s + (to.s - from.s) * e };
      apply();
      tween.current = k < 1 ? requestAnimationFrame(tick) : 0;
    };
    tween.current = requestAnimationFrame(tick);
  };
  const scaleOfStep = (i: number, focus = 1) => stepScale(screenSize(), size, conf.zoomSteps, i, focus);
  /** switches the zoom step around the middle of the screen */
  const zoom = (dir: 1 | -1) => {
    const next = Math.min(conf.zoomSteps.length - 1, Math.max(0, step.current + dir));
    if (next === step.current) return;
    step.current = next;
    const scr = screenSize();
    glide(zoomAround(view.current, scr, size, scaleOfStep(next), [scr.w / 2, scr.h / 2], pad()));
  };

  // first view: the next mission (or the home) in the middle; the picture follows the screen when it is resized
  useEffect(() => {
    const first = shown.find((n) => open.includes(n.id));
    const at = (first && atOf(first.id)) ?? home;
    set(focusView(screenSize(), size, scaleOfStep(0), at, [0.5, START_Y], pad()));
    const ro = new ResizeObserver(() => {
      set({ ...view.current, s: scaleOfStep(step.current) });
      setLevel((l) => Math.max(l, levelOf(screenSize())));
    });
    ro.observe(pan.current!);
    return () => {
      ro.disconnect();
      stopTween();
    };
  }, []);

  // drag panning (mouse, touch, pen): a press only becomes a drag after DRAG_THRESHOLD, so taps on nodes still click;
  // two fingers switch the zoom step (pinch), the wheel does the same
  const drag = useRef({ id: -1, x: 0, y: 0, sx: 0, sy: 0, active: false, vx: 0, vy: 0, t: 0, swallow: false, swallowTimer: 0, raf: 0 });
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);
  const panBy = (dx: number, dy: number) => set({ ...view.current, x: view.current.x + dx, y: view.current.y + dy });
  const stopGlide = () => {
    cancelAnimationFrame(drag.current.raf);
    drag.current.raf = 0;
  };
  useEffect(() => () => {
    stopGlide();
    clearTimeout(drag.current.swallowTimer);
  }, []);
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) pinch.current = spread();
    if (drag.current.id !== -1) return;
    stopGlide();
    stopTween();
    clearTimeout(drag.current.swallowTimer); // a new touch ends the swallowing of the last drag's click
    Object.assign(drag.current, { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, active: false, vx: 0, vy: 0, t: e.timeStamp, swallow: false });
  };
  const onMove = (e: PointerEvent) => {
    const p = pan.current;
    const d = drag.current;
    const f = fingers.current.get(e.pointerId);
    if (f) Object.assign(f, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2 && pinch.current > 0) {
      const k = spread() / pinch.current;
      if (k > PINCH_STEP || k < 1 / PINCH_STEP) {
        zoom(k > 1 ? 1 : -1);
        pinch.current = spread();
      }
    }
    if (!p || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_THRESHOLD) return;
      d.active = true;
      p.setPointerCapture(e.pointerId);
      p.classList.add('is-dragging');
    }
    d.x = e.clientX;
    d.y = e.clientY;
    panBy(dx, dy);
    const dt = Math.max(8, e.timeStamp - d.t);
    d.vx = Math.max(-MAX_GLIDE, Math.min(MAX_GLIDE, 0.8 * d.vx + 0.2 * (dx / dt) * 16));
    d.vy = Math.max(-MAX_GLIDE, Math.min(MAX_GLIDE, 0.8 * d.vy + 0.2 * (dy / dt) * 16));
    d.t = e.timeStamp;
  };
  const onUp = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2) pinch.current = 0;
    const p = pan.current;
    const d = drag.current;
    if (!p || e.pointerId !== d.id) return;
    d.id = -1;
    p.classList.remove('is-dragging');
    if (!d.active) return;
    d.active = false;
    if (e.type === 'pointerup') {
      // the click that follows a real drag is not a tap; touch browsers may send it late, so it stays
      // swallowed until the next pointerdown or 350 ms, whichever comes first
      d.swallow = true;
      clearTimeout(d.swallowTimer);
      d.swallowTimer = window.setTimeout(() => (d.swallow = false), SWALLOW_MS);
    }
    if (e.timeStamp - d.t > 80) return; // held still before release: no glide
    const stepGlide = () => {
      d.vx *= INERTIA_DECAY;
      d.vy *= INERTIA_DECAY;
      if (Math.abs(d.vx) < 0.3 && Math.abs(d.vy) < 0.3) return void (d.raf = 0);
      panBy(d.vx, d.vy);
      d.raf = requestAnimationFrame(stepGlide);
    };
    d.raf = requestAnimationFrame(stepGlide);
  };

  /** A chosen node comes a little closer and rests above the card; choosing nothing lets the view go back to its zoom step. */
  const choose = (id: string | null) => {
    setMenu(false);
    setSel(id);
    chosen.current = id;
    // opening the card of a haunt takes its NEU mark (story 5.6)
    const seen = id?.startsWith(HAUNT) ? c.haunts.find((h) => h.id === id.slice(HAUNT.length)) : undefined;
    if (seen?.new) campaignCommand({ type: 'seeHaunt', id: seen.id });
    const scr = screenSize();
    const at = id ? atOf(id) : null;
    if (at) glide(focusView(scr, size, scaleOfStep(step.current, conf.focusZoom), at, [0.5, REST_Y], pad()));
    else glide(zoomAround(view.current, scr, size, scaleOfStep(step.current), [scr.w / 2, scr.h * REST_Y], pad()));
  };
  const node = sel && !sel.startsWith(HAUNT) ? nodes.find((n) => n.id === sel)! : null;
  const haunt = sel?.startsWith(HAUNT) ? c.haunts.find((h) => h.id === sel.slice(HAUNT.length)) : undefined;
  /** data attributes that pin an element over a place (percent of the picture) */
  const over = (at: readonly [number, number]) => ({ 'data-x': at[0], 'data-y': at[1] });
  const ends = (at: readonly [number, number]) => `${at[0]},${at[1]}`;

  return (
    <div class="wm">
      <div
        class="wm__pan"
        ref={pan}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => {
          e.preventDefault();
          zoom(e.deltaY < 0 ? 1 : -1);
        }}
        onClickCapture={(e) => {
          if (!drag.current.swallow) return;
          e.stopPropagation();
          e.preventDefault();
        }}
        // the capture above does not hold back the pan's own listener: a click on the bare map after a drag is no tap either
        onClick={() => !drag.current.swallow && choose(null)}
      >
        <div class="wm__picture" ref={picture} style={{ width: `${size[0]}px`, height: `${size[1]}px` }}>
          {/* one picture for the whole map: the overview until the sharp level shows, then only the sharp one (story 15.12) */}
          {sharp !== 'ready' && (
            <img
              class="wm__img"
              src={assetUrl(`world/${world.image}.webp`)}
              width={size[0]}
              height={size[1]}
              alt=""
              draggable={false}
              decoding="async"
              onLoad={() => setLoaded('ready')}
              onError={() => setLoaded('failed')}
            />
          )}
          {sharpSrc && sharp !== 'failed' && (
            <img
              class={`wm__img wm__img--sharp ${sharp === 'ready' ? '' : 'is-loading'}`}
              src={sharpSrc}
              width={size[0]}
              height={size[1]}
              alt=""
              draggable={false}
              decoding="async"
              // decoded off the main thread before it replaces the overview, so the swap does not stall a frame
              onLoad={(e) => void e.currentTarget.decode().then(() => setSharp('ready'), () => setSharp('ready'))}
              onError={() => setSharp('failed')}
            />
          )}
          {/* town pictures on their painted plateaus; a missing one shows a place sign instead of an empty plateau */}
          {world.places.map((p) => {
            if (!p.site) return null;
            const pic = siteImage(p, conds, missingSites);
            if (pic === 'none') return null;
            const foot = { left: `${p.site.foot[0]}%`, top: `${p.site.foot[1]}%` };
            return pic === null ? (
              <span key={p.id} class="wm-site wm-site--missing" style={foot}>
                <Icon name="home" size={72} />
              </span>
            ) : (
              <img
                key={p.id}
                class="wm-site"
                src={assetUrl(`world/sites/${pic}.webp`)}
                style={{ ...foot, width: `${p.site.width}%` }}
                alt=""
                draggable={false}
                onError={() => setMissingSites((m) => (m.includes(pic) ? m : [...m, pic]))}
              />
            );
          })}
          {fog.length > 0 && <canvas class="wm__fog" ref={fogCanvas} width={conf.fog.px} height={conf.fog.px} aria-hidden="true" />}
          {liftOn && (
            <canvas
              class={`wm__fog wm__fog--lift ${lift === 'lifting' ? 'is-lifting' : ''}`}
              style={{ transitionDuration: `${conf.fogLiftMs}ms` }}
              ref={liftCanvas}
              onTransitionEnd={() => setLift(null)}
              width={conf.fog.px}
              height={conf.fog.px}
              aria-hidden="true"
            />
          )}
        </div>
        <div class="wm__world" ref={layer}>
          <svg class="wm__paths" ref={paths} aria-hidden="true">
            {/* the road network (story 15.12): the geography, not the campaign order; dimmed towards places not unlocked yet */}
            {roadsOf(world, act, known).map((r) => (
              <g key={r.key} class={`wm__road wm__road--${r.kind}${r.dim ? ' is-dim' : ''}`}>
                <line data-a={ends(r.a)} data-b={ends(r.b)} class="wm__path wm__path--edge" />
                <line data-a={ends(r.a)} data-b={ends(r.b)} class="wm__path" />
              </g>
            ))}
          </svg>
          {fog.length > 0 &&
            world.regions
              .filter((r) => r.act > act)
              .map((r) =>
                r.act === soonAct ? (
                  <Piece key={r.id} class="wm-soon" {...over(r.at)} role="status">
                    <b>{t('ui.map.actSoon', { act: r.act, name: t(`act.${r.act}.name`) })}</b>
                    <span>{t('ui.map.actSoonHint')}</span>
                  </Piece>
                ) : (
                  <div key={r.id} class="wm-region" {...over(r.at)} aria-hidden="true">
                    {t(`world.region.${r.id}`)}
                  </div>
                ),
              )}
          {/* the home is a place on the map as well: a tent in the camp, the castle after mission 1-6 */}
          <button
            type="button"
            class="wm-node wm-node--home"
            {...over(home)}
            aria-label={t(`home.${c.home.kind}.title`)}
            onClick={(e) => (e.stopPropagation(), (screen.value = { name: 'camp' }))}
          >
            <span class="wm-node__head">
              <Icon name={c.home.kind === 'castle' ? 'castle' : 'camp'} size={22} />
            </span>
            <i class="wm-node__tail" />
            <span class="wm-node__label">{t(`home.${c.home.kind}.title`)}</span>
          </button>
          {stones.map(({ node: id, at, done, fan }) => {
            const n = nodes.find((x) => x.id === id)!;
            return (
              <button
                key={n.id}
                type="button"
                class={`wm-node ${done ? 'wm-node--done' : 'wm-node--story'} ${n.kind === 'side' ? 'wm-node--side' : ''} ${sel === n.id ? 'is-sel' : ''}`}
                style={fan ? { marginLeft: `${fan * FAN_PX}px` } : undefined}
                {...over(at)}
                aria-label={t(n.titleKey)}
                aria-pressed={sel === n.id}
                onClick={(e) => (e.stopPropagation(), choose(n.id))}
              >
                <span class="wm-node__head">
                  <b>{n.kind === 'side' && !done ? '!' : (labelOf(world, n.id) ?? '·')}</b>
                </span>
                <i class="wm-node__tail" />
                {!done && <span class="wm-node__label">{t(`map.${n.map}.name`)}</span>}
              </button>
            );
          })}
          {/* haunts: red stones with the face of their lieutenant beside the story stone of their map (DESIGN.md map-node) */}
          {c.haunts.map((h) => {
            const key = `${HAUNT}${h.id}`;
            const at = atOf(key);
            const lt = data.lieutenants[h.lt];
            if (!at || !lt) return null;
            return (
              <button
                key={key}
                type="button"
                class={`wm-node wm-node--haunt ${sel === key ? 'is-sel' : ''}`}
                {...over(at)}
                aria-label={t('ui.map.haunt.stone', { name: t(lt.nameKey), place: t(`map.${h.map}.name`) })}
                aria-pressed={sel === key}
                onClick={(e) => (e.stopPropagation(), choose(key))}
              >
                <span class="wm-node__head">
                  <UnitHead portrait={lt.portrait} classId={lt.class} name={t(lt.nameKey)} size={38} />
                </span>
                {h.new && <i class="wm-node__new">{t('ui.map.haunt.new')}</i>}
                <i class="wm-node__tail" />
              </button>
            );
          })}
        </div>
      </div>
      {notice && (
        <Piece class="wm__loading" role="status">
          {t(notice === 'missing' ? 'ui.map.mapMissing' : 'ui.map.loading')}
        </Piece>
      )}
      <div class="wm__hud">
        <div class="wm__top">
          <Piece class="wm-act">
            <span class="wm-act__badge">{act}</span>
            <span>
              <small>{t('ui.map.act', { act, season: t(`act.${act}.season`) })}</small>
              <b>{t(`act.${act}.name`)}</b>
            </span>
          </Piece>
          <button type="button" class="wm__round" aria-label={t('ui.menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <Icon name={menu ? 'close' : 'menu'} size={22} />
          </button>
        </div>
        <Wallet data={data} gold={c.gold} materials={c.materials} />
        <PackRing />
        {menu && (
          <Piece class="wm-menu">
            <SecondaryButton
              onClick={() => {
                setMenu(false);
                setSaving(true);
              }}
            >
              {t('ui.save.title')}
            </SecondaryButton>
            <SecondaryButton onClick={() => (screen.value = { name: 'chronicle', from: 'worldmap' })}>{t('ui.chronicle.title')}</SecondaryButton>
            <SecondaryButton onClick={() => (screen.value = { name: 'options', back: { name: 'worldmap' } })}>{t('ui.options')}</SecondaryButton>
            <SecondaryButton onClick={() => (screen.value = { name: 'handbook', back: { name: 'worldmap' } })}>{t('handbook.ui.title')}</SecondaryButton>
            <SecondaryButton onClick={() => (screen.value = { name: 'title' })}>{t('ui.end.toTitle')}</SecondaryButton>
          </Piece>
        )}
      </div>
      <div class="wm__bottom">
        {haunt ? (
          <HauntCard id={haunt.id} />
        ) : node ? (
          <NodeCard id={node.id} />
        ) : (
          <>
            {waiting && (
              <Piece class="wm-more" role="status">
                <b>{t('ui.map.moreMissions')}</b>
                <span>{t('ui.map.moreMissionsHint')}</span>
              </Piece>
            )}
            <nav class="wm-nav">
              <button type="button" onClick={() => (screen.value = { name: 'camp' })}>
                <Icon name="camp" size={26} />
                {t('ui.map.home')}
              </button>
              <button type="button" onClick={() => (screen.value = { name: 'troop', from: 'worldmap' })}>
                <Icon name="company" size={26} />
                {t('ui.troop.title')}
              </button>
              <button
                type="button"
                class={knowsWanted ? '' : 'is-dim'}
                aria-disabled={knowsWanted ? undefined : 'true'}
                onClick={() => (knowsWanted ? (screen.value = { name: 'wanted', from: 'worldmap' }) : setToast(t('ui.map.soon.wanted')))}
              >
                <Icon name="wanted" size={26} />
                {t('ui.map.wanted')}
              </button>
              <button type="button" onClick={() => (screen.value = { name: 'chronicle', from: 'worldmap' })}>
                <Icon name="log" size={26} />
                {t('ui.map.chronicle')}
              </button>
            </nav>
          </>
        )}
      </div>
      {backupAct === null && lift === 'title' && <ActTitle act={act} onDone={closeTitle} />}
      {backupAct !== null && !saving && <BackupSheet act={backupAct} />}
      {saving && <SaveSheet onClose={() => setSaving(false)} onToast={setToast} />}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </div>
  );
}

/** The card of a chosen node: kicker, title, goal / places / level chips, reward, "Aufstellung" and "Aufbrechen". */
function NodeCard({ id }: { id: string }) {
  const c = campaign.value!;
  const n = findNode(data, id)!;
  // a mission of an act pack that is still loading is visible, but starts only afterwards (story 7.2)
  const pack = packNeededFor(n);
  const map = data.maps[n.map];
  if (pack || !map) {
    return (
      <Piece class="wm-card" onClick={(e) => e.stopPropagation()}>
        <div class="wm-card__kicker">{t(n.kind === 'side' ? 'ui.map.side.kicker' : 'ui.map.kicker', { node: nodeShort(id) })}</div>
        <h2 class="wm-card__title">{t(`map.${n.map}.name`)}</h2>
        <PackWait pack={pack ?? ''} />
      </Piece>
    );
  }
  const done = c.completed.includes(id);
  // story 11.8: a goal with a second phase has its own tag ("Survive, then escape"); the icon is that of the first part
  // the difficulty the next battle is played on: its round limit (hard deadlines) is part of the goal
  const resolved = objectivesOf(map, c.settings.difficulty);
  const limit = turnLimitOf(resolved);
  const goal = map.objectives.victory.type;
  const tag = goalKey(map.objectives.victory);
  // a lieutenant who joined into a full company: mercenaries have to go before the next mission (story 3.7)
  const over = armyOverLimit(data, c);
  return (
    <Piece class="wm-card" onClick={(e) => e.stopPropagation()}>
      <div class="wm-card__kicker">{t(n.kind === 'side' ? 'ui.map.side.kicker' : 'ui.map.kicker', { node: nodeShort(id) })}</div>
      <h2 class="wm-card__title">{t(`map.${n.map}.name`)}</h2>
      <div class="wm-card__tags">
        <span class="wm-tag">
          <Icon name={GOAL_ICON[goal] ?? 'target'} size={15} />
          {t(`ui.map.tag.${tag}`)}
        </span>
        {limit !== undefined && <span class="wm-tag">{t('ui.obj.turnLimitGoal', { turns: limit })}</span>}
        <span class="wm-tag">
          <Icon name="company" size={15} />
          {t('ui.map.places', { n: map.deploy.max })}
        </span>
        <span class="wm-tag">{t('ui.map.level', { n: nodeLevel(data, c, n) })}</span>
      </div>
      {done ? (
        <p class="wm-card__done">{t('ui.map.done')}</p>
      ) : (
        <>
          <div class="wm-card__reward">
            <Amount resource="gold" value={map.goldReward} />
            {map.objectives.side.length > 0 && <span>{t('ui.map.side', { n: map.objectives.side.length })}</span>}
          </div>
          {over && (
            <p class="wm-card__warn" role="alert">
              {t('ui.army.over', { n: over.dismiss })}
            </p>
          )}
          <div class="wm-card__buttons">
            <PrimaryButton disabled={!!over} onClick={() => playNode(id)}>{t('ui.hub.setOut')}</PrimaryButton>
          </div>
        </>
      )}
    </Piece>
  );
}

/**
 * The card of a chosen haunt (story 5.6): where, the goal of its variant, the places, the lieutenant who flees at 0 HP and the
 * reward as symbol + number (the gold is halved from the 4th haunt since the last story mission). No countdown, no expiry.
 */
function HauntCard({ id }: { id: string }) {
  const c = campaign.value!;
  const h = c.haunts.find((x) => x.id === id)!;
  const node = storyNodeOf(data, h.map)!;
  const pack = packNeededFor(node);
  const base = data.maps[h.map];
  if (pack || !base) {
    return (
      <Piece class="wm-card" onClick={(e) => e.stopPropagation()}>
        <div class="wm-card__kicker">{t('ui.map.haunt.kicker', { node: nodeShort(node.id) })}</div>
        <h2 class="wm-card__title">{t(`map.${h.map}.name`)}</h2>
        <PackWait pack={pack ?? ''} />
      </Piece>
    );
  }
  const map = hauntMap(data, h.map, h.variant, h.lt);
  const goal = map.objectives.victory; // haunt maps have no second phase (story 11.8)
  const lt = data.lieutenants[h.lt]!;
  const gold = hauntGold(data);
  const material = bountyMaterialId(data, h.lt);
  const over = armyOverLimit(data, c);
  const turns = 'turns' in goal ? goal.turns : 0;
  return (
    <Piece class="wm-card wm-card--haunt" onClick={(e) => e.stopPropagation()}>
      <div class="wm-card__kicker">{t('ui.map.haunt.kicker', { node: nodeShort(node.id) })}</div>
      <h2 class="wm-card__title">{t(`map.${h.map}.name`)}</h2>
      <div class="wm-card__tags">
        <span class="wm-tag">
          <Icon name={GOAL_ICON[goal.type] ?? 'target'} size={15} />
          {t(`ui.map.haunt.goal.${h.variant}`, { n: turns })}
        </span>
        <span class="wm-tag">
          <Icon name="company" size={15} />
          {t('ui.map.places', { n: map.deploy.max })}
        </span>
      </div>
      <div class="wm-haunt-lt">
        <UnitHead portrait={lt.portrait} classId={lt.class} name={t(lt.nameKey)} size={36} />
        <span>
          <b>{t(lt.nameKey)}</b>
          <small>{t('ui.map.haunt.flees')}</small>
        </span>
      </div>
      <div class="wm-card__reward">
        <Amount resource="gold" value={hauntHalved(data, c) ? Math.round(gold / 2) : gold} />
        {material && <Amount material={itemDef(data, material)} value={data.balance.haunt.material.min} max={data.balance.haunt.material.max} />}
      </div>
      {over && (
        <p class="wm-card__warn" role="alert">
          {t('ui.army.over', { n: over.dismiss })}
        </p>
      )}
      <div class="wm-card__buttons">
        <PrimaryButton disabled={!!over} onClick={() => playHaunt(id)}>{t('ui.hub.setOut')}</PrimaryButton>
      </div>
    </Piece>
  );
}
