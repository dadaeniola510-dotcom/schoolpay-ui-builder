import { Reveal } from "@/components/motion/Reveal";

type PhotoBreakProps = {
  src: string;
  alt: string;
  caption?: string;
  /** Optional overlay heading for context. */
  heading?: string;
};

/**
 * Full-bleed human photography section to break up the icon-only visual language.
 * Uses a 16:7 aspect crop with a subtle navy gradient scrim for text legibility.
 */
export function PhotoBreak({ src, alt, caption, heading }: PhotoBreakProps) {
  return (
    <section className="border-t border-border/70">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
        <Reveal>
          <figure className="relative overflow-hidden rounded-2xl border border-border shadow-lift">
            <div className="aspect-[16/9] sm:aspect-[16/7]">
              <img
                src={src}
                alt={alt}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
            {(heading || caption) && (
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/80 via-navy/30 to-transparent p-5 sm:p-8">
                {heading && (
                  <p className="font-display text-lg font-semibold text-parchment sm:text-xl">
                    {heading}
                  </p>
                )}
                {caption && (
                  <p className="mt-1 text-sm text-parchment/70">{caption}</p>
                )}
              </figcaption>
            )}
          </figure>
        </Reveal>
      </div>
    </section>
  );
}

export default PhotoBreak;
