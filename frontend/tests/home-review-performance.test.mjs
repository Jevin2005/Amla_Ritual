import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const cssModulePlugin = {
  name: "css-module-stub",
  setup(build) {
    build.onResolve({ filter: /\.module\.css$/ }, (args) => ({ path: args.path, namespace: "css-stub" }));
    build.onLoad({ filter: /.*/, namespace: "css-stub" }, () => ({
      contents: "export default new Proxy({}, { get: (_, key) => String(key) });",
      loader: "js",
    }));
  },
};
const bundle = (await build({
  stdin: {
    contents: 'export { VideoReviewsSection } from "./src/widgets/home/video-reviews-section"; export { VideoReviewModal } from "./src/features/reviews/video-review-modal";',
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
  },
  tsconfig: fileURLToPath(new URL("../tsconfig.json", import.meta.url)),
  bundle: true, platform: "node", format: "cjs", write: false,
  plugins: [cssModulePlugin],
  external: ["react", "react/jsx-runtime", "next/image", "next/link", "@/features/store/store-provider", "@/features/reviews/review-card"],
})).outputFiles[0].text;

const videos = Array.from({ length: 6 }, (_, index) => ({
  id: `video-${index}`, creator: `Customer ${index}`, title: `Story ${index}`,
  duration: "0:45", image: `/poster-${index}.jpg`, videoUrl: `/story-${index}.mp4`,
  productTag: "Amla", productSlug: "amla-powder", testimonial: "Test fixture",
}));
const store = { content: { customerReviews: [], videoReviews: videos }, products: [], addToCart() {} };

function events(extra = {}) {
  const listeners = new Map();
  return {
    ...extra, listeners,
    addEventListener(type, callback) {
      const callbacks = listeners.get(type) || new Set();
      callbacks.add(callback); listeners.set(type, callbacks);
    },
    removeEventListener(type, callback) { listeners.get(type)?.delete(callback); },
    emit(type) { for (const callback of listeners.get(type) || []) callback(); },
  };
}

function fixture({ hooks = false, reduced = false } = {}) {
  const effects = [], refs = [], stateChanges = [], observers = [], frames = new Map();
  let frameId = 0;
  let scrollTarget = null;
  const document = events({ hidden: false, body: { style: { overflow: "" } }, activeElement: null });
  const window = events({
    innerHeight: 800,
    scrollY: 0,
    scrollTo: (opts) => { scrollTarget = opts; },
    matchMedia: () => ({ matches: reduced }),
  });
  const react = hooks ? {
    ...React,
    useRef(initial) { const ref = { current: initial }; refs.push(ref); return ref; },
    useState(initial) {
      let value = typeof initial === "function" ? initial() : initial;
      return [value, (next) => {
        const result = typeof next === "function" ? next(value) : next;
        if (!Object.is(result, value)) stateChanges.push(result);
        value = result;
      }];
    },
    useMemo: (fn) => fn(), useCallback: (fn) => fn,
    useEffect: (fn) => effects.push(fn),
  } : React;
  const context = vm.createContext({
    module: { exports: {} }, URL, console, document, window,
    HTMLElement: class {}, localStorage: { getItem: () => null },
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); },
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; observers.push(this); }
      observe() {} disconnect() { this.disconnected = true; }
    },
    require(name) {
      if (name === "react") return react;
      if (name === "@/features/store/store-provider") return { useStore: () => store };
      if (name === "@/features/reviews/review-card") return { ReviewCard: () => null };
      if (name === "next/image") return function MockImage(props) {
        const imageProps = { ...props };
        delete imageProps.fill;
        return React.createElement("img", imageProps);
      };
      if (name === "next/link") return function MockLink(props) { return React.createElement("a", props); };
      return require(name);
    },
  });
  vm.runInContext(bundle, context);
  return {
    ...context.module.exports, effects, refs, stateChanges, observers, frames, document, window,
    getScrollTarget: () => scrollTarget,
    flush() { const pending = [...frames.values()]; frames.clear(); pending.forEach((callback) => callback()); },
  };
}

function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}

test("six home stories render posters without loading any video or iframe", () => {
  const { VideoReviewsSection } = fixture();
  const html = renderToStaticMarkup(React.createElement(VideoReviewsSection));
  assert.equal((html.match(/aria-label="Play Story/g) || []).length, 6);
  assert.equal((html.match(/src="\/poster-\d\.jpg"/g) || []).length, 6);
  assert.doesNotMatch(html, /<video|<iframe|story-\d\.mp4|preload="auto"/);
});

test("vertical page scroll does not move the video coverflow or attach window scroll listeners", () => {
  const env = fixture({ hooks: true });
  env.VideoReviewsSection();
  const cleanup = env.effects.map((effect) => effect()).filter(Boolean);
  assert.equal(env.window.listeners.get("scroll")?.size || 0, 0);
  env.window.emit("scroll");
  assert.equal(env.frames.size, 0);
  assert.equal(env.stateChanges.every((change) => typeof change !== "number"), true);
  assert.equal(env.getScrollTarget(), null);
  cleanup.forEach((dispose) => dispose());
});

test("arrow controls advance independently without scrolling the page and active story opens modal", () => {
  const env = fixture({ hooks: true, reduced: true });
  const tree = env.VideoReviewsSection();
  const elements = nodes(tree);
  const nextButton = elements.find((node) => node.props?.["aria-label"] === "Next story");
  nextButton.props.onClick();
  assert.equal(env.getScrollTarget(), null, "must not call window.scrollTo");
  assert.equal(env.stateChanges.at(-1), 1);
  const playButton = elements.find((node) => node.props?.["aria-label"] === "Play Story 0 by Customer 0");
  playButton.props.onClick();
  assert.equal(env.stateChanges.at(-1), videos[0]);
});

test("coverflow cards flow purely horizontally left to right without vertical tilt", () => {
  const env = fixture();
  const html = renderToStaticMarkup(React.createElement(env.VideoReviewsSection));
  const transforms = [...html.matchAll(/transform:(translate3d\([^;"]+)/g)].map((m) => m[1]);
  assert.equal(transforms.length, 6);
  assert.equal(transforms[0], "translate3d(0.00%, 0, 0.0px) rotateY(0.00deg) scale(1.000)");
  assert.equal(transforms[1], "translate3d(62.00%, 0, -110.0px) rotateY(-22.00deg) scale(0.850)");
  assert.equal(transforms[2], "translate3d(106.00%, 0, -220.0px) rotateY(-34.00deg) scale(0.700)");
  assert.doesNotMatch(html, /rotateX\(/);
});

test("horizontal drag, wheel, and arrow keys scroll the coverflow independently and clean up", () => {
  const env = fixture({ hooks: true, reduced: true });
  const tree = env.VideoReviewsSection();
  const elements = nodes(tree);
  const sticky = elements.find((node) => node.props?.className === "reelSticky");
  const stage = elements.find((node) => node.props?.id === "home-video-stories");
  const stickyEvents = events();
  sticky.props.ref.current = stickyEvents;
  const captured = [];
  stage.props.ref.current = {
    clientWidth: 300,
    setPointerCapture: (id) => captured.push(["set", id]),
    releasePointerCapture: (id) => captured.push(["rel", id]),
  };
  const cleanup = env.effects.map((effect) => effect()).filter(Boolean);

  // Horizontal drag right -> left advances smoothly and suppresses accidental click.
  stage.props.onPointerDown({ pointerId: 1, button: 0, isPrimary: true, clientX: 250, clientY: 300, timeStamp: 100 });
  stage.props.onPointerMove({ pointerId: 1, clientX: 130, clientY: 302, timeStamp: 180 });
  assert.deepEqual(captured[0], ["set", 1]);
  assert.equal(env.getScrollTarget(), null);
  assert.ok(env.stateChanges.at(-1) > 0.5);
  stage.props.onPointerUp({ type: "pointerup", pointerId: 1, clientX: 130, clientY: 302, timeStamp: 200 });
  assert.deepEqual(captured[1], ["rel", 1]);
  assert.equal(env.stateChanges.filter((v) => typeof v === "number").at(-1), 1);
  let prevented = false, stopped = false;
  stage.props.onClickCapture({ detail: 1, timeStamp: 250, preventDefault: () => { prevented = true; }, stopPropagation: () => { stopped = true; } });
  assert.equal(prevented && stopped, true);

  // Horizontal trackpad wheel scrubs coverflow independently without scrolling window.
  let wheelPrevented = false;
  for (const cb of stickyEvents.listeners.get("wheel") || []) {
    cb({ ctrlKey: false, metaKey: false, shiftKey: false, deltaX: 130, deltaY: 0, deltaMode: 0, preventDefault: () => { wheelPrevented = true; } });
  }
  assert.equal(wheelPrevented, true);
  assert.equal(env.stateChanges.at(-1), 1.5);
  assert.equal(env.getScrollTarget(), null);

  // Vertical wheel must NOT be intercepted.
  let verticalPrevented = false;
  for (const cb of stickyEvents.listeners.get("wheel") || []) {
    cb({ ctrlKey: false, metaKey: false, shiftKey: false, deltaX: 0, deltaY: 120, deltaMode: 0, preventDefault: () => { verticalPrevented = true; } });
  }
  assert.equal(verticalPrevented, false);

  // ArrowRight steps forward from progressRef (1.5 -> round 2 -> 3).
  let keyPrevented = false;
  stage.props.onKeyDown({ key: "ArrowRight", preventDefault: () => { keyPrevented = true; } });
  assert.equal(keyPrevented, true);
  assert.equal(env.stateChanges.at(-1), 3);
  assert.equal(env.getScrollTarget(), null);

  cleanup.forEach((dispose) => dispose());
  assert.equal(stickyEvents.listeners.get("wheel")?.size || 0, 0);
});

test("the selected modal owns one player and releases it on close or hides it on tab switch", () => {
  const env = fixture({ hooks: true });
  const tree = env.VideoReviewModal({ video: videos[0], onClose() {} });
  const mediaNodes = nodes(tree).filter((node) => node.type === "video");
  assert.equal(mediaNodes.length, 1);
  assert.equal(mediaNodes[0].props.preload, "none");
  const player = {
    src: videos[0].videoUrl, pauses: 0, loads: 0,
    getAttribute() { return this.src; },
    removeAttribute() { this.src = null; },
    pause() { this.pauses++; }, load() { this.loads++; },
  };
  mediaNodes[0].props.ref.current = player;
  const cleanup = env.effects.map((effect) => effect()).filter(Boolean);
  assert.equal(env.document.body.style.overflow, "hidden");
  env.document.hidden = true; env.document.emit("visibilitychange");
  assert.equal(player.pauses, 1);
  cleanup.forEach((dispose) => dispose());
  assert.equal(player.src, null);
  assert.equal(player.loads, 1);
  assert.equal(env.document.body.style.overflow, "");
  assert.equal(env.document.listeners.get("visibilitychange").size, 0);
  // Effect replay must restore a source released by React Strict Mode.
  const replayCleanup = env.effects[1]();
  assert.equal(player.src, videos[0].videoUrl);
  replayCleanup();
});
