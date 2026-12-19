import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: "#08090B", 2: "#0D0F12", 3: "#12151A" },
        line: { DEFAULT: "#22262D", 2: "#2E333C" },
        ink: { DEFAULT: "#E8EAED", 2: "#9299A3", 3: "#59616D" },
        accent: "rgb(var(--accent) / <alpha-value>)",
        pos: "#47D993",
        warn: "#E8B85A",
        alert: "#E06C75",
        info: "#6F9FFF",
      },
      fontFamily: {
        sans: ['"Space Grotesk Variable"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono Variable"', "ui-monospace", "monospace"],
      },
      borderRadius: { sm: "2px", DEFAULT: "3px", md: "4px" },
      fontSize: { micro: ["10px", { lineHeight: "14px", letterSpacing: "0.14em" }] },
    },
  },
  plugins: [],
} satisfies Config;
