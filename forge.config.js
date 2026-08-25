module.exports = {
  packagerConfig: {
    asar: {
      unpack: '**/node_modules/better-sqlite3/build/Release/*.node'
    },
    ignore: (file) => {
      if (!file) return false;
      if (file === '/node_modules') return false;
      if (file.startsWith('/node_modules/')) {
        const allowed = [
          '/node_modules/better-sqlite3',
          '/node_modules/bindings',
          '/node_modules/file-uri-to-path'
        ];
        return !allowed.some(prefix => file === prefix || file.startsWith(prefix + '/'));
      }
      return !(
        file.startsWith('/.vite') ||
        file === '/package.json'
      );
    }
  },
  rebuildConfig: {},
  makers: [
    { name: '@electron-forge/maker-squirrel', config: {} },
    { name: '@electron-forge/maker-zip', platforms: ['darwin', 'linux'] },
    { name: '@electron-forge/maker-dmg', config: {} },
    { name: '@electron-forge/maker-deb', config: {} }
  ],
  plugins: [{ name: '@electron-forge/plugin-vite', config: { build: [{ entry: 'electron/main.ts', config: 'vite.main.config.ts' }, { entry: 'electron/preload.ts', config: 'vite.preload.config.ts' }], renderer: [{ name: 'main_window', config: 'vite.renderer.config.ts' }] } }]
};
