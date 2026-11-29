import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { rendererNames, render, renderSvg } from '@inkstick/core';

const profile = await mkdtemp(join(tmpdir(), 'inkstick-svg-browser.'));
const executable = process.env.INKSTICK_BROWSER || 'google-chrome';
const svg = async (name, renderer) => renderSvg(
  await readFile(new URL(`../examples/${name}.ink`, import.meta.url), 'utf8'), { renderer },
);
const invoke = (fn, ...args) => `(${fn.toString()})(...${JSON.stringify(args)})`;
const nextPaint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
let browser, socket;

try {
  const sections = await Promise.all(rendererNames.map(async renderer => {
    const [graph, sequence] = await Promise.all([svg('svg-graph-focus', renderer), svg('svg-sequence-follow', renderer)]);
    return `<section id="${renderer}-graph">${graph}</section><section id="${renderer}-sequence" class="scroll">${sequence}</section>`;
  }));
  const cargo = JSON.parse(await readFile(new URL('../examples/responsive-colors.json', import.meta.url), 'utf8'));
  const appearances = await Promise.all(rendererNames.map(async renderer => {
    const fixed = { ...cargo, exportOptions: { svg: { responsiveColorScheme: false } } };
    const [paired, light, dark] = await Promise.all([
      render(cargo, { renderer }),
      render({ ...fixed, colorScheme: 'light' }, { renderer }),
      render({ ...fixed, colorScheme: 'dark' }, { renderer }),
    ]);
    return { renderer, paired, light, dark };
  }));
  const page = join(profile, 'examples.html');
  await writeFile(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0}svg{display:block}.scroll{height:300px;width:760px;overflow:auto;border:2px solid}#appearance{position:fixed;inset:0;background:white}</style>${sections.join('')}<div id="appearance" hidden></div>`);
  const args = ['--headless', '--disable-gpu', '--disable-dev-shm-usage', '--disable-background-networking',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'];
  if (process.getuid?.() === 0) args.unshift('--no-sandbox');
  browser = spawn(executable, args, { stdio:['ignore','ignore','pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error(`Timed out starting ${executable}.`)), 10000);
    browser.once('error', error => { clearTimeout(timer); reject(error); });
    browser.once('exit', code => { clearTimeout(timer); reject(new Error(`Browser exited with status ${code}.`)); });
    browser.stderr.on('data', chunk => {
      output = (output + chunk).slice(-8192);
      const address = /DevTools listening on (ws:\/\/\S+)/.exec(output)?.[1];
      if (address) { clearTimeout(timer); resolve(address); }
    });
  });
  const tabs = await fetch(`http://${new URL(endpoint).host}/json`, {signal:AbortSignal.timeout(5000)}).then(response => response.json());
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out opening the browser connection.')), 10000);
    socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, {once:true});
    socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Browser connection failed.')); }, {once:true});
  });
  let serial = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data), request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Browser command ${method} timed out.`)); }, 10000);
    pending.set(id, {resolve,reject,timer});
    socket.send(JSON.stringify({id,method,params}));
  });
  const evaluate = async (fn, ...args) => {
    const answer = await command('Runtime.evaluate', {expression:invoke(fn,...args),awaitPromise:true,returnByValue:true});
    if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text);
    return answer.result.value;
  };
  await command('Network.enable');
  await command('Network.setBlockedURLs', {urls:['http://*','https://*','ftp://*']});
  await command('Emulation.setDeviceMetricsOverride', {width:1200,height:1100,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate', {url:pathToFileURL(page).href});
  let ready = false;
  for (let count = 0; count < 100 && !ready; count++) {
    ready = await evaluate(() => document.readyState === 'complete' && document.querySelectorAll('svg[data-svg-ready]').length === 4);
    if (!ready) await delay(25);
  }
  assert.ok(ready, 'Interactive SVG roots initialized.');

  async function key(selector, value, code) {
    await evaluate(query => document.querySelector(query).focus(), selector);
    for (const type of ['keyDown','keyUp']) await command('Input.dispatchKeyEvent', {type,key:value,code});
  }

  for (const renderer of rendererNames) {
    const graph = `#${renderer}-graph`, sequence = `#${renderer}-sequence`;
    const desk = `${graph} [data-svg-focus-node="Desk"]`;
    const pin = `${sequence} [data-svg-pin]`;
    const dimmed = () => evaluate(selector => Array.from(document.querySelectorAll(`${selector} [data-svg-focus-node][data-svg-dimmed="true"]`),
      node => node.dataset.svgFocusNode).sort(), graph);
    const target = await evaluate(selector => {
      const text = document.querySelector(`${selector} text`);
      text.scrollIntoView({block:'center'});
      const box = text.getBoundingClientRect();
      return {x:Math.round(box.left + box.width / 2), y:Math.round(box.top + box.height / 2)};
    }, desk);
    for (const type of ['mousePressed','mouseReleased']) await command('Input.dispatchMouseEvent', {...target,type,button:'left',clickCount:1});
    assert.deepEqual(await dimmed(), ['Rack','Receipt','Storage']);
    await key(desk, 'Escape', 'Escape');
    assert.deepEqual(await dimmed(), []);
    await evaluate(selector => document.querySelector(selector).scrollIntoView({block:'start'}), sequence);
    await key(pin, 'Enter', 'Enter');
    await evaluate(selector => { document.querySelector(selector).scrollTop = 300; }, sequence);
    await evaluate(nextPaint);
    const view = await evaluate(selector => {
      const pane = document.querySelector(selector);
      const heading = pane.querySelector('[data-svg-floating-header]');
      return {display:heading.getAttribute('display'),
        offset:heading.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientTop,
        participants:Array.from(heading.querySelectorAll('[data-svg-header-copy]'), node => node.dataset.participant)};
    }, sequence);
    assert.equal(view.display,'inline');
    assert.ok(Math.abs(view.offset) < 1.5);
    assert.deepEqual(view.participants,['Courier','Desk','Locker']);
    await key(pin, 'Escape', 'Escape');
    assert.equal(await evaluate(selector => document.querySelector(selector).getAttribute('aria-pressed'), pin), 'false');
    console.log(`${renderer} graph focus and Sequence header scrolling passed.`);
  }
  // See the same upper-left region in the combined SVG and in a regular,
  // independently measured render. Capture the larger outer bounds separately.
  await evaluate(() => {
    for (const section of document.querySelectorAll('body > section')) section.remove();
  });
  // One SVG per document view prevents unrelated standalone exports from
  // resolving identically named gradient IDs in one another.
  const show = svg => evaluate(async markup => {
    const view = document.getElementById('appearance');
    view.innerHTML = markup;
    view.hidden = false;
    await document.fonts.ready;
  }, svg);
  for (const { renderer, paired, light, dark } of appearances) {
    for (const [scheme, expected] of [['light', light], ['dark', dark]]) {
      await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await show(paired.svg);
      await evaluate(nextPaint);
      const active = await evaluate(() => {
        const root = document.querySelector('#appearance > svg');
        const visible = [...root.children].filter(node =>
          node.hasAttribute('data-inkstick-color-scheme') && getComputedStyle(node).display !== 'none');
        const { width, height } = root.getBoundingClientRect();
        return { scenes: visible.map(node => node.getAttribute('data-inkstick-color-scheme')), width, height };
      });
      assert.deepEqual(active, { scenes: [scheme], width: paired.width, height: paired.height });
      const clip = { x: 0, y: 0, width: expected.width, height: expected.height, scale: 1 };
      const capture = () => command('Page.captureScreenshot', { format: 'png', clip });
      const actualPixels = await capture();
      await show(expected.svg);
      await evaluate(nextPaint);
      const control = await capture();
      assert.equal(actualPixels.data === control.data, true, `${renderer} ${scheme} screenshots differ.`);
      console.log(`${renderer} responsive ${scheme} viewport and browser screenshot matched.`);
    }
  }
} finally {
  socket?.close();
  if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
    const closed = once(browser, 'exit');
    browser.kill();
    await closed;
  }
  await rm(profile, {recursive:true,force:true,maxRetries:5,retryDelay:100});
}
