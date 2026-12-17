import { response, route } from '@stacksjs/router'
import { discoverLocalStorageSources } from './local-discovery'

route.get('/api/desktop/status', () => response.json({
  app: 'StorageHQ',
  cdnDomain: 'cdnhq.org',
  ok: true,
  host: 'craft-native-appkit',
  sources: discoverLocalStorageSources().length,
}))

route.get('/api/desktop/discovery', () => response.json({
  data: discoverLocalStorageSources(),
}))
