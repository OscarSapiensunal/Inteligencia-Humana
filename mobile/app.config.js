module.exports = ({ config }) => {
  const iosId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const localHttp = process.env.IH_ALLOW_LOCAL_HTTP === 'true';
  const scheme = iosId?.split('.').reverse().join('.');
  return {
    ...config,
    ios: {
      ...config.ios,
      ...(localHttp ? { infoPlist: {
        ...config.ios?.infoPlist,
        NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
        NSLocalNetworkUsageDescription: 'Conecta con el servidor local de pruebas de Inteligencia Humana.',
      } } : {}),
    },
    plugins: [
      ...(config.plugins ?? []),
      ['expo-build-properties', { android: { usesCleartextTraffic: localHttp } }],
      ...(scheme ? [['@react-native-google-signin/google-signin', { iosUrlScheme: scheme }]] : []),
    ],
  };
};
