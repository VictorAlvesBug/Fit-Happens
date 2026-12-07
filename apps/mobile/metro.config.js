// Configuração do Metro para o monorepo.
//
// A API (Next.js) usa outra versão do React, que o npm instala na raiz do
// monorepo, enquanto o app fica com a sua em apps/mobile/node_modules. Sem isto,
// pacotes içados para a raiz (react-native, expo-router...) importam o React da
// raiz e o bundle leva duas cópias: o app fecha ao abrir. Aqui todo `react`
// resolve sempre para a cópia do app.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

const singletons = ["react", "react-dom"];
const appRoot = __dirname;

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const pkg = singletons.find((name) => moduleName === name || moduleName.startsWith(`${name}/`));
  if (pkg) {
    // Resolve como se o import viesse de dentro do app.
    return context.resolveRequest(
      { ...context, originModulePath: path.join(appRoot, "index.js") },
      moduleName,
      platform,
    );
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
