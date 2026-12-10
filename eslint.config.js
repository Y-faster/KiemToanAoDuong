import js from "@eslint/js";
import tseslint from "typescript-eslint";

const corePackages = ["packages/pave-common/**/*.ts", "packages/tccs39/**/*.ts", "packages/optimizer/**/*.ts"];

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/coverage/**", "tools/**", "reference/**"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error"
    }
  },
  {
    // Quy tắc lõi (CLAUDE.md): không any, không ép kiểu `as`, không import từ apps/.
    files: corePackages,
    rules: {
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "no-restricted-imports": ["error", { patterns: [{ group: ["**/apps/**"], message: "Lõi không được import từ apps/." }] }]
    }
  }
);
