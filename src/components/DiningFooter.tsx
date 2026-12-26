import Link from "next/link";

export function DiningFooter() {
  return (
    <footer className="dining-footer">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <span className="font-semibold">Twiggy Genie <span className="font-normal">· Dining room</span></span>
        <nav aria-label="Policies">
          <Link href="/returns-refunds">Returns &amp; refunds</Link>
        </nav>
      </div>
    </footer>
  );
}
