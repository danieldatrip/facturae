/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },

        /* ── Facturae design tokens (brandbook: sunflower-gold sobre crema) ── */
        sunflower: {
          50: "#fef7e7",
          100: "#fdefce",
          200: "#fadf9e",
          300: "#f8ce6d",
          400: "#f6be3c",
          500: "#f4ae0b",
          600: "#c38b09",
          700: "#926807",
          800: "#614605",
          900: "#312302",
          950: "#221802",
        },
        wa: "#25d366",
        shell: "#f3ebd6",
        surface: "#fffefb",
        cream: {
          DEFAULT: "#f7f0dc",
          2: "#fbf6e8",
          hover: "#f3ead3",
        },
        ink: {
          DEFAULT: "#221802",
          2: "#5d4f2c",
          muted: "#988b64",
        },
        rule: {
          DEFAULT: "#ece0c2",
          2: "#e6d9b9",
        },
        /* rampa de datos (heatmaps / barras) */
        lv: {
          0: "#efe7d1",
          1: "#fadf9e",
          2: "#f6be3c",
          3: "#f4ae0b",
          4: "#c38b09",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        card: "20px",
        "card-sm": "14px",
        input: "12px",
      },
      fontFamily: {
        sans: ["Inter Variable", "Inter", "system-ui", "sans-serif"],
        serif: ["Fraunces Variable", "Fraunces", "Times New Roman", "serif"],
        mono: ["JetBrains Mono Variable", "JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(34,24,2,.05)",
        card: "0 1px 2px rgba(34,24,2,.04), 0 1px 3px rgba(34,24,2,.03)",
        active: "0 1px 2px rgba(34,24,2,.07), 0 3px 8px -3px rgba(34,24,2,.10)",
        panel: "0 1px 2px rgba(34,24,2,.04), 0 18px 40px -20px rgba(34,24,2,.16)",
        float: "0 12px 24px -8px rgba(34,24,2,.12), 0 4px 8px rgba(34,24,2,.04)",
      },
    },
  },
  plugins: [],
}
