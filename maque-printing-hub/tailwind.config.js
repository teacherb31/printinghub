/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        paper: "#fff9ed",
        toner: "#293241",
        coral: "#ff8a80",
        aqua: "#67d4c0",
        lemon: "#ffe66d",
        ink: "#5d5fef",
      },
      boxShadow: {
        soft: "0 18px 50px rgba(41, 50, 65, 0.12)",
      },
    },
  },
  plugins: [],
};
