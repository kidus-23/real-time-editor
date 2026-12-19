import Link from "next/link";

export default function KenMark() {
  return (
    <Link href="/" aria-label="Ken home" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md font-serif text-[1.8rem] leading-none tracking-tight">
      <span aria-hidden="true" className="grid size-8 place-items-center rounded-[7px] bg-primary font-serif text-xl text-primary-foreground">
        K
      </span>
      <span aria-hidden="true">Ken<span className="text-ring">.</span></span>
    </Link>
  );
}
