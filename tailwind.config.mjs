/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "rgb(var(--cream-50) / <alpha-value>)",
          100: "rgb(var(--cream-100) / <alpha-value>)",
          200: "rgb(var(--cream-200) / <alpha-value>)",
        },
        ink: {
          900: "rgb(var(--ink-900) / <alpha-value>)",
          700: "rgb(var(--ink-700) / <alpha-value>)",
          500: "rgb(var(--ink-500) / <alpha-value>)",
          300: "rgb(var(--ink-300) / <alpha-value>)",
        },
        terracotta: {
          500: "rgb(var(--terracotta-500) / <alpha-value>)",
          600: "rgb(var(--terracotta-600) / <alpha-value>)",
          700: "rgb(var(--terracotta-700) / <alpha-value>)",
        },
        sage: {
          500: "rgb(var(--sage-500) / <alpha-value>)",
          600: "rgb(var(--sage-600) / <alpha-value>)",
        },
      },
      fontFamily: {
        display: ['"Fraunces"', "ui-serif", "Georgia", "serif"],
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
        mono: [
          '"Consolas"',
          '"Monaco"',
          '"Andale Mono"',
          '"Ubuntu Mono"',
          "monospace",
        ],
      },
      maxWidth: {
        prose: "68ch",
      },
      typography: ({ theme }) => ({
        DEFAULT: {
          css: {
            "--tw-prose-body": theme("colors.ink.700"),
            "--tw-prose-headings": theme("colors.ink.900"),
            "--tw-prose-links": theme("colors.terracotta.600"),
            "--tw-prose-bold": theme("colors.ink.900"),
            "--tw-prose-quotes": theme("colors.ink.700"),
            "--tw-prose-code": theme("colors.ink.900"),
            fontFamily: theme("fontFamily.sans").join(", "),
            h1: { fontFamily: theme("fontFamily.display").join(", ") },
            h2: { fontFamily: theme("fontFamily.display").join(", ") },
            h3: { fontFamily: theme("fontFamily.display").join(", ") },
          },
        },
      }),
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
