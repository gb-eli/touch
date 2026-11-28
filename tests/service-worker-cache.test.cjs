const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('Service worker versiona o próprio cache e remove apenas versões anteriores do TV TOUCH', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../public/service-worker.js'), 'utf8');
  const handlers = new Map();
  const opened = [];
  const deleted = [];
  const previousCache = 'tvtouch-studio-v0.0.0';
  const unrelatedCache = 'other-app';
  const storage = new Set([previousCache, unrelatedCache]);
  let claimed = false;

  vm.runInNewContext(source, {
    self: {
      addEventListener: (event, handler) => handlers.set(event, handler),
      skipWaiting: () => {},
      clients: { claim: () => { claimed = true; } },
    },
    caches: {
      open: async (name) => {
        opened.push(name);
        storage.add(name);
        return { addAll: async () => {} };
      },
      keys: async () => [...storage],
      delete: async (name) => {
        deleted.push(name);
        return storage.delete(name);
      },
    },
  }, { filename: 'service-worker.js' });

  function dispatch(event) {
    let pending;
    handlers.get(event)({ waitUntil: (promise) => { pending = promise; } });
    assert.ok(pending, event + ' deve aguardar a finalização do cache');
    return pending;
  }

  await dispatch('install');
  assert.equal(opened.length, 1);
  assert.match(opened[0], /^tvtouch-studio-v\d+\.\d+\.\d+(?:-[a-z0-9-]+)?$/);
  assert.notEqual(opened[0], previousCache);
  await dispatch('activate');
  assert.deepEqual(deleted, [previousCache]);
  assert.deepEqual(storage, new Set([opened[0], unrelatedCache]));
  assert.equal(claimed, true);
});
