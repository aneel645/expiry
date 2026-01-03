const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

const expoArrRaw = Array.isArray(expoConfig) ? expoConfig : [expoConfig];
const expoArr = expoArrRaw.flat(Infinity).filter(Boolean);

const withFiles = expoArr
  .filter((c) => !Array.isArray(c))
  .map((c) => {
    if (!c || typeof c !== "object") {
      return {
        files: ["**/*.{js,jsx,ts,tsx}"],
      };
    }

    if ("files" in c) {
      return c;
    }

    return {
      ...c,
      files: ["**/*.{js,jsx,ts,tsx}"],
    };
  });

module.exports = defineConfig([
  ...withFiles,
  {
    ignores: ["dist/*"],
  },
]);
