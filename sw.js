/* 中华美食千百道 v50.0 Service Worker */
const CACHE_NAME = 'cr-v50';
const SHELL = ['./', './index.html', './chinese_recipes_500.html', './manifest.json', './assets/icon.svg'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 数据文件：网络优先（带版本号），离线时回退缓存
  if (url.pathname.includes('recipes_data')) {
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match(req, { ignoreSearch: true })).then(r => r || caches.match('./recipes_data.json')))
    );
    return;
  }

  // 页面：网络优先，保证部署后立即可见新版本；离线回退缓存
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('./chinese_recipes_500.html')))
    );
    return;
  }

  // 静态资源：缓存优先，miss 时网络兜底并写入缓存
  // v34：离线且未缓存时，图片等资源返回 404，不再用 HTML 冒充（避免坏图/解析错误）
  e.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => req.destination === 'document'
      ? caches.match('./chinese_recipes_500.html')
      : new Response('', { status: 404, statusText: 'Offline' })))
  );
});
