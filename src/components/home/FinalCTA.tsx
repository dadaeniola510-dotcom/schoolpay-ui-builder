import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";

export function FinalCTA() {
  return (
    <section className="border-t border-border/70 bg-navy">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <div className="text-center">
            <h2 className="mx-auto max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-parchment sm:text-4xl lg:text-5xl">
              Ready to run your school smarter?
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-parchment/70">
              Bring academics, finance, communication and school administration together
              in one platform. Start your free trial today — no credit card required.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/register-school"
                className="inline-flex items-center justify-center rounded-xl bg-brass px-7 py-3 text-sm font-medium text-navy shadow-lift transition-transform hover:-translate-y-0.5"
              >
                Start Your Free Trial
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-xl border border-parchment/30 px-7 py-3 text-sm font-medium text-parchment transition-colors hover:bg-navy-soft"
              >
                Sign In
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default FinalCTA;
