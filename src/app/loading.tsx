/**
 * Заглушка, которую Next.js показывает сразу после клика, пока сервер готовит страницу.
 * Шапка остаётся на месте (она в layout), меняется только эта область — сайт не «зависает».
 */
export default function Loading() {
  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-8" aria-busy="true" data-loading-skeleton>
      <div className="skeleton h-12 w-2/3 max-w-xl" />
      <div className="skeleton mt-4 h-5 w-1/2 max-w-md" />
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        <div className="skeleton h-48" />
        <div className="skeleton h-48" />
        <div className="skeleton h-48" />
      </div>
    </main>
  );
}
