"use client";

import dynamic from "next/dynamic";

/**
 * Интро-ролик (≈40 КБ кода и стилей) не входит в первую загрузку главной:
 * он подгружается после того, как страница уже показана, и сам решает, запускаться ли.
 */
export const IntroFilmLazy = dynamic(() => import("./IntroFilm").then((m) => m.IntroFilm), { ssr: false });
