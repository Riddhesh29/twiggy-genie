import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fff3ed",
          100: "#fce1d4",
          200: "#f7c3ae",
          300: "#f0a17f",
          400: "#db704c",
          500: "#c24a24",
          600: "#ab2e07",
          700: "#8f2708",
          800: "#67230c",
          900: "#461b0d"
        },
        leaf: {
          50: "#e6f7f5",
          100: "#c2efe9",
          600: "#0f766e",
          700: "#115e59"
        },
        citrus: {
          50: "#fff8eb",
          100: "#fef3c7",
          200: "#fde68a",
          500: "#f59e0b",
          600: "#d97706",
          700: "#b45309",
          800: "#78350f"
        },
        tg: {
          primary: "#254C3B",
          "on-primary": "#FFFFFF",
          "primary-container": "#346348",
          "primary-soft": "#E3EBDD",
          "on-primary-soft": "#254C3B",
          accent: "#B65335",
          "accent-hover": "#93412A",
          "accent-soft": "#F8E3D7",
          "on-accent-soft": "#773B27",
          secondary: "#416747",
          "on-secondary": "#FFFFFF",
          "secondary-container": "#E3EBDD",
          "on-secondary-container": "#294936",
          tertiary: "#006191",
          "tertiary-container": "#E6F2FF",
          "on-tertiary-container": "#004767",
          warning: "#9A5B00",
          "warning-container": "#FFF1D5",
          "on-warning-container": "#613900",
          error: "#BE123C",
          "on-error": "#FFFFFF",
          "error-container": "#FFE4E6",
          "on-error-container": "#881337",
          surface: "#F6F3EB",
          "surface-lowest": "#FFFDF7",
          "surface-low": "#EFEADF",
          "surface-container": "#EAE5D9",
          "surface-high": "#E3DCCE",
          "surface-highest": "#D6CEBF",
          "on-surface": "#26372D",
          "on-surface-variant": "#526056",
          outline: "#6F776A",
          "outline-variant": "#DDD6C7",
          "inverse-surface": "#26313A",
          "inverse-on-surface": "#FDF9F3"
        }
      },
      fontFamily: {
        sans: ['"Montserrat"', "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        headline: ['"Syne"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Syne"', "ui-sans-serif", "system-ui", "sans-serif"],
        body: ['"Montserrat"', "ui-sans-serif", "system-ui", "sans-serif"],
        label: ['"Montserrat"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"Spline Sans Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      boxShadow: {
        card: "0 1px 2px rgba(17, 32, 25, 0.05), 0 6px 20px -12px rgba(17, 32, 25, 0.14)",
        elevated: "0 18px 42px -18px rgba(14, 36, 26, 0.28)",
        panel: "0 12px 32px -20px rgba(14, 36, 26, 0.22)"
      },
      transitionDuration: {
        "state-change": "140ms"
      }
    }
  },
  plugins: []
};

export default config;
