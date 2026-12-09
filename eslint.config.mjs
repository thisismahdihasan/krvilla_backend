import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      // Database rule from CLAUDE.md: always select the fields we need
      "no-restricted-syntax": [
        "error",
        {
          selector: "Property[key.name='include']",
          message: "Do not use include. Use select (see CLAUDE.md, database rules).",
        },
      ],
    },
  },
);
