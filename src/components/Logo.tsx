import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex min-h-[44px] shrink-0 items-center gap-2.5 text-xl font-extrabold tracking-tight">
      <span aria-hidden="true" className="inline-block h-8 w-8 rounded-full border-2 border-white bg-sun" />
      Let&apos;s meet!
    </Link>
  );
}
