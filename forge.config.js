module.exports = {
  packagerConfig: {
    asar: true,
    extraResource: [
      'node_modules/better-sqlite3',
      'node_modules/bindings',
      'node_modules/file-uri-to-path'
    ],
    ignore: (file) => {
      if (!file) return false;
      return !(
        file.startsWith('/.vite') ||
        file.startsWith('/node_modules/better-sqlite3') ||
        file.startsWith('/node_modules/bindings') ||
        file.startsWith('/node_modules/file-uri-to-path') ||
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
