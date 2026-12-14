const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// El cliente móvil reutiliza reglas, tipos y formato del frontend web.
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../frontend/src')];
module.exports = config;
