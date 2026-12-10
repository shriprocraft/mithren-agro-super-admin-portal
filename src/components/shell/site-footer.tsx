import { footerCredit } from "@/config/brand";

/**
 * The footer, always full-width at the end of the document flow (never fixed or absolutely positioned),
 * centred: copyright and ownership, a short rule, then the "Crafted & Engineered by Shri Pro Craft" credit
 * and its services line. The same wording as the Customer App (footerCredit).
 */
export function SiteFooter() {
  return (
    <footer className="w-full border-t border-border bg-card px-4 py-6 text-center sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl space-y-1 text-xs leading-relaxed text-pretty text-muted-foreground sm:text-[0.8125rem]">
        <p>{footerCredit.copyright}</p>
        <p>{footerCredit.ownership}</p>
      </div>
      <div aria-hidden="true" className="mx-auto my-3.5 h-px w-14 bg-border" />
      <div className="mx-auto max-w-2xl space-y-1">
        <p className="text-sm text-muted-foreground">
          {footerCredit.craftedBy}{" "}
          <a
            href={footerCredit.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${footerCredit.developer} (opens in a new tab)`}
            className="rounded-md px-0.5 font-semibold text-foreground underline-offset-4 transition-colors outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {footerCredit.developer}
          </a>
        </p>
        <p className="text-xs tracking-wide text-pretty text-muted-foreground">{footerCredit.services}</p>
      </div>
    </footer>
  );
}
