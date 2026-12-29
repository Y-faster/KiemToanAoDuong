import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

/* Mã màu trực tiếp (#rrggbb, rgb(), hsl()) bị cấm trong giao diện: màu chỉ lấy từ tokens.css qua lớp Tailwind. */
const colorLiteral = "/#[0-9a-fA-F]{3,8}\\b|\\b(?:rgba?|hsla?|oklch|oklab)\\(/";
const noColorLiteral = [
  "error",
  { selector: `Literal[value=${colorLiteral}]`, message: "Không viết mã màu trực tiếp: dùng token của @kiemtoan/ui (tokens.css)." },
  { selector: `TemplateElement[value.raw=${colorLiteral}]`, message: "Không viết mã màu trực tiếp: dùng token của @kiemtoan/ui (tokens.css)." }
];

const corePackages = ["packages/pave-common/**/*.ts", "packages/tccs39/**/*.ts", "packages/optimizer/**/*.ts"];

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/coverage/**", "tools/**", "reference/**", "apps/web/.next/**", "apps/web/out/**", "apps/web/next-env.d.ts", "apps/web/test-results/**", "apps/web/playwright-report/**"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ["**/*.ts", "**/*.tsx"],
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
  },
  {
    files: ["apps/web/**/*.{ts,tsx}", "packages/ui/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: { ...reactHooks.configs.recommended.rules, "no-restricted-syntax": noColorLiteral }
  },
  {
    files: ["apps/web/e2e/**/*.mjs", "apps/web/scripts/**/*.mjs"],
    languageOptions: { globals: { process: "readonly", console: "readonly" } }
  }
);
