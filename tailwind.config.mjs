/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "#fdf9f3",
          100: "#faf2e6",
          200: "#f5ead9",
        },
        ink: {
          900: "#2a1f17",
          700: "#4a382a",
          500: "#7a6350",
          300: "#b5a593",
        },
        terracotta: {
          500: "#c9602e",
          600: "#b34f20",
          700: "#8f3e19",
        },
        sage: {
          500: "#7a8c6a",
          600: "#6a7c5a",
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
