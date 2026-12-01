import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        /*
         * Триада на цветовом круге (RYB): сине-фиолетовый, жёлто-зелёный, красно-оранжевый.
         * Названия токенов прежние, чтобы не переписывать классы во всём проекте:
         *   night, ink, violet, sky — сине-фиолетовая семья (фон, контур, светлые карточки)
         *   sun, mint               — жёлто-зелёная семья (лайм — главные кнопки, бледный лайм — плашки)
         *   coral, pink             — красно-оранжевая семья (акцент и персиковые карточки)
         */
        night: "#2A1A78", // фон страниц
        ink: "#170E42", // контуры и тёмный текст
        sky: "#9F94FF", // лавандово-сиреневый
        violet: "#C9C0FF", // светлая лаванда
        sun: "#C8F542", // лайм, главный акцент
        mint: "#E6FBA4", // бледный лайм
        coral: "#FF6A3D", // красно-оранжевый
        pink: "#FFB49B", // персиковый
      },
      fontFamily: {
        // Один шрифт для всего текста; display оставлен как псевдоним для заголовков
        sans: ["LM Sans", "Montserrat", "system-ui", "sans-serif"],
        display: ["LM Sans", "Montserrat", "system-ui", "sans-serif"],
      },
      boxShadow: {
        pop: "5px 5px 0 #0E0830",
        "pop-sm": "3px 3px 0 #0E0830",
        "pop-lg": "8px 8px 0 #0E0830",
      },
    },
  },
  plugins: [],
};

export default config;
