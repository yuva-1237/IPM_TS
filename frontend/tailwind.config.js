/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#142B4A",
          deep: "#0B1930",
        },
        govblue: "#2563EB",
        tealaccent: "#0D9488",
        canvas: "#F5F7FB",
        surface: "#FFFFFF",
        ink: {
          DEFAULT: "#172033",
          muted: "#64748B",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
