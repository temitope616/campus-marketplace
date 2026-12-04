import { Container } from "./container";

/** Simple, readable layout for information and policy pages. */
export function ContentPage({ title, intro, updated, children }: { title: string; intro?: string; updated?: string; children: React.ReactNode }) {
  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
      {intro && <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{intro}</p>}
      {updated && <p className="mt-2 text-xs text-muted-foreground">Last updated {updated}</p>}
      <div className="mt-8 space-y-8 text-[0.9375rem] leading-relaxed [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_p+p]:mt-3">
        {children}
      </div>
    </Container>
  );
}
